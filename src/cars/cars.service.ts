import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { resolveAssetUrl } from '../common/asset-url.util.js';
import { CloudinaryService } from '../common/cloudinary.service.js';
import { formatIsoDate, parseRentalDate, rangesOverlap } from '../common/date-range.util.js';
import { t } from '../common/i18n/messages.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import {
  carFavorites,
  carImages,
  cars,
  carTypes,
  locations,
  orderItems,
  orders,
} from '../database/schema/index.js';
import type { CarAvailabilityQueryDto } from './dto/car-availability-query.dto.js';
import type { CreateCarDto } from './dto/create-car.dto.js';
import type { ListCarsQueryDto } from './dto/list-cars-query.dto.js';
import type { ListFavoritesQueryDto } from './dto/list-favorites-query.dto.js';
import type { UpdateCarDto } from './dto/update-car.dto.js';
import type { UploadCarImageDto } from './dto/upload-car-image.dto.js';

export interface FilterTagResponse {
  types: { id: number; name: string; total: number }[];
  brands: { name: string; total: number }[];
  capacities: { id: number; name: string; total: number }[];
  price_range: { min: number; max: number };
}

export interface CarCardResponse {
  id: number;
  name: string;
  brand: string;
  thumbnail_url: string;
  steering: string;
  gasoline: number;
  price: number;
  sale_price: number;
  capacity: number;
  type: string;
  is_favorite: boolean;
  updated_at: string;
}

export interface ListCarsResponse {
  items: CarCardResponse[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
}

export interface CarDetailResponse {
  id: number;
  name: string;
  brand: string;
  description: string;
  steering: string;
  gasoline: number;
  sale_price: number;
  price: number;
  avg_rating: number;
  capacity: number;
  car_type: string;
  location: number;
  is_favorite: boolean;
  images: {
    image_url: string;
    title: string;
    content: string;
  }[];
}

@Injectable()
export class CarsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async getCarTags(): Promise<{ message: string; data: FilterTagResponse }> {
    const [typeRows, brandRows, capacityRows, priceRows] = await Promise.all([
      this.db
        .select({
          id: carTypes.id,
          name: carTypes.name,
          total: sql<number>`count(${cars.id})::int`,
        })
        .from(carTypes)
        .leftJoin(cars, and(eq(cars.carTypeId, carTypes.id), eq(cars.isAvailable, true)))
        .groupBy(carTypes.id, carTypes.name)
        .orderBy(asc(carTypes.id)),

      this.db
        .select({
          name: cars.brand,
          total: sql<number>`count(*)::int`,
        })
        .from(cars)
        .where(eq(cars.isAvailable, true))
        .groupBy(cars.brand)
        .orderBy(asc(cars.brand)),

      this.db
        .select({
          capacity: cars.capacity,
          total: sql<number>`count(*)::int`,
        })
        .from(cars)
        .where(eq(cars.isAvailable, true))
        .groupBy(cars.capacity)
        .orderBy(asc(cars.capacity)),

      this.db
        .select({
          min: sql<number>`coalesce(min(case when ${cars.salePrice} > 0 then ${cars.salePrice} else ${cars.price} end), 0)::float`,
          max: sql<number>`coalesce(max(${cars.price}), 0)::float`,
        })
        .from(cars)
        .where(eq(cars.isAvailable, true)),
    ]);

    const priceRange = priceRows[0] ?? { min: 0, max: 0 };

    return {
      message: 'Success',
      data: {
        types: typeRows.map((row) => ({
          id: row.id,
          name: row.name,
          total: Number(row.total),
        })),
        brands: brandRows.map((row) => ({
          name: row.name,
          total: Number(row.total),
        })),
        capacities: capacityRows.map((row) => ({
          id: row.capacity,
          name: String(row.capacity),
          total: Number(row.total),
        })),
        price_range: {
          min: Math.floor(Number(priceRange.min)),
          max: Math.ceil(Number(priceRange.max)),
        },
      },
    };
  }

  async findAll(
    query: ListCarsQueryDto,
    userId?: string,
  ): Promise<{ message: string; data: ListCarsResponse }> {
    const limit = query.limit ?? 9;
    const page = Math.max(1, query.page ?? query.offset ?? 1);
    const skip = (page - 1) * limit;

    const conditions: SQL[] = [eq(cars.isAvailable, true)];

    if (query.filter === 'popular') {
      conditions.push(eq(cars.isPopular, true));
    } else if (query.filter === 'recommended') {
      conditions.push(eq(cars.isRecommended, true));
    }

    const rawTypeIds = query.type_ids ?? query.type;
    if (rawTypeIds) {
      const parsedIds = rawTypeIds
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((v) => Number.isInteger(v) && v > 0);
      if (parsedIds.length > 0) {
        conditions.push(inArray(cars.carTypeId, parsedIds));
      }
    }

    const rawBrands = query.brands ?? query.brand;
    if (rawBrands) {
      const parsedBrands = rawBrands
        .split(',')
        .map((v) => v.trim().toLowerCase())
        .filter((v) => v.length > 0);
      if (parsedBrands.length > 0) {
        conditions.push(inArray(sql`lower(${cars.brand})`, parsedBrands));
      }
    }

    const rawCapacities = query.capacities ?? query.capacity;
    if (rawCapacities) {
      const parsedCapacities = rawCapacities
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((v) => Number.isInteger(v) && v > 0);
      if (parsedCapacities.length > 0) {
        conditions.push(inArray(cars.capacity, parsedCapacities));
      }
    }

    const maxPrice =
      query.max_price !== undefined
        ? query.max_price
        : query.price !== undefined && Number.isFinite(Number(query.price))
          ? Number(query.price)
          : undefined;
    if (maxPrice !== undefined && maxPrice > 0) {
      conditions.push(
        lte(
          sql<number>`case when ${cars.salePrice} > 0 then ${cars.salePrice} else ${cars.price} end`,
          maxPrice,
        ),
      );
    }

    if (query.pickup_location_id) {
      const locId = Number(query.pickup_location_id);
      if (Number.isInteger(locId) && locId > 0) {
        conditions.push(eq(cars.locationId, locId));
      }
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(cars.name, pattern),
        ilike(cars.brand, pattern),
        ilike(carTypes.name, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = and(...conditions);

    const [totalResult, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(cars)
        .innerJoin(carTypes, eq(cars.carTypeId, carTypes.id))
        .where(whereClause),

      this.db
        .select({
          id: cars.id,
          name: cars.name,
          brand: cars.brand,
          thumbnailUrl: cars.thumbnailUrl,
          steering: cars.steering,
          gasoline: cars.gasoline,
          price: cars.price,
          salePrice: cars.salePrice,
          capacity: cars.capacity,
          typeName: carTypes.name,
          updatedAt: cars.updatedAt,
        })
        .from(cars)
        .innerJoin(carTypes, eq(cars.carTypeId, carTypes.id))
        .where(whereClause)
        .orderBy(desc(cars.isPopular), asc(cars.id))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalResult[0]?.total ?? 0);

    let favoriteCarIds = new Set<number>();
    if (userId && rows.length > 0) {
      const favRows = await this.db
        .select({ carId: carFavorites.carId })
        .from(carFavorites)
        .where(
          and(
            eq(carFavorites.userId, userId),
            inArray(
              carFavorites.carId,
              rows.map((r) => r.id),
            ),
          ),
        );
      favoriteCarIds = new Set(favRows.map((r) => r.carId));
    }

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => ({
          id: row.id,
          name: row.name,
          brand: row.brand,
          thumbnail_url: resolveAssetUrl(row.thumbnailUrl),
          steering: row.steering,
          gasoline: row.gasoline,
          price: row.price,
          sale_price: row.salePrice,
          capacity: row.capacity,
          type: row.typeName,
          is_favorite: favoriteCarIds.has(row.id),
          updated_at: row.updatedAt.toISOString(),
        })),
        pagination: {
          total,
          limit,
          offset: page,
        },
      },
    };
  }

  async findOne(
    id: number,
    userId?: string,
  ): Promise<{ message: string; data: CarDetailResponse }> {
    const [car] = await this.db
      .select({
        id: cars.id,
        name: cars.name,
        brand: cars.brand,
        description: cars.description,
        steering: cars.steering,
        gasoline: cars.gasoline,
        price: cars.price,
        salePrice: cars.salePrice,
        avgRating: cars.avgRating,
        capacity: cars.capacity,
        carType: carTypes.name,
        locationId: cars.locationId,
        thumbnailUrl: cars.thumbnailUrl,
      })
      .from(cars)
      .innerJoin(carTypes, eq(cars.carTypeId, carTypes.id))
      .where(eq(cars.id, id))
      .limit(1);

    if (!car) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id }));
    }

    const images = await this.db
      .select({
        id: carImages.id,
        imageUrl: carImages.imageUrl,
        title: carImages.title,
        content: carImages.content,
      })
      .from(carImages)
      .where(eq(carImages.carId, id))
      .orderBy(asc(carImages.sortOrder), asc(carImages.id));

    let isFavorite = false;
    if (userId) {
      const [fav] = await this.db
        .select({ id: carFavorites.id })
        .from(carFavorites)
        .where(and(eq(carFavorites.userId, userId), eq(carFavorites.carId, id)))
        .limit(1);
      isFavorite = Boolean(fav);
    }

    const mappedImages =
      images.length > 0
        ? images.map((img) => ({
            id: img.id,
            image_url: resolveAssetUrl(img.imageUrl),
            title: img.title,
            content: img.content,
          }))
        : [
            {
              image_url: resolveAssetUrl(car.thumbnailUrl),
              title: car.name,
              content: car.description,
            },
          ];

    return {
      message: 'Success',
      data: {
        id: car.id,
        name: car.name,
        brand: car.brand,
        description: car.description,
        steering: car.steering,
        gasoline: car.gasoline,
        sale_price: car.salePrice,
        price: car.price,
        avg_rating: car.avgRating,
        capacity: car.capacity,
        car_type: car.carType,
        location: car.locationId,
        is_favorite: isFavorite,
        images: mappedImages,
      },
    };
  }

  async getCarAvailability(carId: number, query: CarAvailabilityQueryDto) {
    const [car] = await this.db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.id, carId))
      .limit(1);

    if (!car) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id: carId }));
    }

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const fromDate = query.from ? parseRentalDate(query.from) : todayUtc;
    const defaultTo = new Date(todayUtc.getTime() + 90 * 86_400_000);
    const toDate = query.to ? parseRentalDate(query.to) : defaultTo;

    if (!fromDate || !toDate) {
      throw new BadRequestException(t('CAR_AVAILABILITY_INVALID_DATES'));
    }
    if (toDate.getTime() < fromDate.getTime()) {
      throw new BadRequestException(t('CAR_AVAILABILITY_RANGE_INVALID'));
    }

    const activeRows = await this.db
      .select({
        pickupDate: orderItems.pickupDate,
        dropoffDate: orderItems.dropoffDate,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(
        and(
          eq(orderItems.carId, carId),
          inArray(orders.status, ['open', 'pending', 'paid']),
        ),
      );

    const bookedRanges = activeRows
      .map((row) => {
        const start = parseRentalDate(row.pickupDate);
        const end = parseRentalDate(row.dropoffDate) ?? start;
        if (!start || !end) {
          return null;
        }
        const normalizedEnd = end.getTime() < start.getTime() ? start : end;
        if (!rangesOverlap(start, normalizedEnd, fromDate, toDate)) {
          return null;
        }
        return {
          startMs: start.getTime(),
          pickup_date: formatIsoDate(start),
          dropoff_date: formatIsoDate(normalizedEnd),
        };
      })
      .filter((item): item is { startMs: number; pickup_date: string; dropoff_date: string } =>
        Boolean(item),
      )
      .sort((a, b) => a.startMs - b.startMs)
      .map(({ pickup_date, dropoff_date }) => ({ pickup_date, dropoff_date }));

    return {
      message: 'Success',
      data: {
        car_id: carId,
        booked_ranges: bookedRanges,
      },
    };
  }

  async findFavorites(userId: string, query: ListFavoritesQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const skip = (page - 1) * limit;

    const [totalResult, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(carFavorites)
        .innerJoin(cars, eq(carFavorites.carId, cars.id))
        .where(eq(carFavorites.userId, userId)),

      this.db
        .select({
          id: cars.id,
          name: cars.name,
          brand: cars.brand,
          thumbnailUrl: cars.thumbnailUrl,
          steering: cars.steering,
          gasoline: cars.gasoline,
          price: cars.price,
          salePrice: cars.salePrice,
          capacity: cars.capacity,
          typeName: carTypes.name,
          updatedAt: cars.updatedAt,
          favoritedAt: carFavorites.createdAt,
        })
        .from(carFavorites)
        .innerJoin(cars, eq(carFavorites.carId, cars.id))
        .innerJoin(carTypes, eq(cars.carTypeId, carTypes.id))
        .where(eq(carFavorites.userId, userId))
        .orderBy(desc(carFavorites.createdAt))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalResult[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => ({
          id: row.id,
          name: row.name,
          brand: row.brand,
          thumbnail_url: resolveAssetUrl(row.thumbnailUrl),
          steering: row.steering,
          gasoline: row.gasoline,
          price: row.price,
          sale_price: row.salePrice,
          capacity: row.capacity,
          type: row.typeName,
          is_favorite: true,
          favorited_at: row.favoritedAt.toISOString(),
          updated_at: row.updatedAt.toISOString(),
        })),
        pagination: {
          total,
          limit,
          offset: page,
        },
      },
    };
  }

  async favoriteCar(userId: string, carId: number) {
    const [car] = await this.db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.id, carId))
      .limit(1);

    if (!car) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id: carId }));
    }

    await this.db
      .insert(carFavorites)
      .values({ userId, carId })
      .onConflictDoNothing({ target: [carFavorites.userId, carFavorites.carId] });

    return {
      message: 'Success',
      data: {
        car_id: carId,
        is_favorite: true,
      },
    };
  }

  async unfavoriteCar(userId: string, carId: number) {
    const [car] = await this.db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.id, carId))
      .limit(1);

    if (!car) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id: carId }));
    }

    await this.db
      .delete(carFavorites)
      .where(and(eq(carFavorites.userId, userId), eq(carFavorites.carId, carId)));

    return {
      message: 'Success',
      data: {
        car_id: carId,
        is_favorite: false,
      },
    };
  }

  async uploadStandaloneImage(file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException(t('CAR_IMAGE_REQUIRED'));
    }

    const stored = await this.cloudinaryService.uploadCarImage(file);
    return {
      message: 'Success',
      data: {
        filename: stored.filename,
        path: stored.path,
        url: stored.url,
        mimetype: file.mimetype,
        size: file.size,
      },
    };
  }

  async addCarImage(carId: number, file: Express.Multer.File, dto: UploadCarImageDto) {
    if (!file) {
      throw new BadRequestException(t('CAR_IMAGE_REQUIRED'));
    }

    const [car] = await this.db
      .select({ id: cars.id, name: cars.name })
      .from(cars)
      .where(eq(cars.id, carId))
      .limit(1);

    if (!car) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id: carId }));
    }

    const stored = await this.cloudinaryService.uploadCarImage(file);

    let created: typeof carImages.$inferSelect;
    try {
      const [inserted] = await this.db
        .insert(carImages)
        .values({
          carId,
          imageUrl: stored.path,
          title: dto.title?.trim() ?? '',
          content: dto.content?.trim() ?? '',
          sortOrder: dto.sort_order ?? 0,
        })
        .returning();
      created = inserted;
    } catch (error) {
      await this.cloudinaryService.deleteImage(stored.path);
      throw error;
    }

    if (dto.is_thumbnail) {
      await this.db
        .update(cars)
        .set({ thumbnailUrl: stored.path })
        .where(eq(cars.id, carId));
    }

    return {
      message: 'Success',
      data: {
        id: created.id,
        car_id: created.carId,
        path: created.imageUrl,
        image_url: resolveAssetUrl(created.imageUrl),
        title: created.title,
        content: created.content,
        sort_order: created.sortOrder,
        is_thumbnail: Boolean(dto.is_thumbnail),
      },
    };
  }

  async deleteCarImage(carId: number, imageId: number) {
    const [existing] = await this.db
      .select()
      .from(carImages)
      .where(and(eq(carImages.id, imageId), eq(carImages.carId, carId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('CAR_IMAGE_NOT_FOUND', { imageId, carId }));
    }

    await this.db
      .delete(carImages)
      .where(and(eq(carImages.id, imageId), eq(carImages.carId, carId)));

    const [otherRef] = await this.db
      .select({ id: carImages.id })
      .from(carImages)
      .where(eq(carImages.imageUrl, existing.imageUrl))
      .limit(1);

    if (!otherRef) {
      await this.cloudinaryService.deleteImage(existing.imageUrl);
    }

    return {
      message: 'Success',
      data: { id: imageId, car_id: carId },
    };
  }

  async getLocations() {
    const rows = await this.db
      .select({
        id: locations.id,
        name: locations.name,
        name_vi: locations.nameVi,
        address: locations.address,
        latitude: locations.latitude,
        longitude: locations.longitude,
      })
      .from(locations)
      .orderBy(asc(locations.id));

    return {
      message: 'Success',
      data: rows,
    };
  }

  async create(dto: CreateCarDto) {
    const salePrice = dto.sale_price ?? 0;
    if (salePrice > 0 && salePrice > dto.price) {
      throw new BadRequestException(t('CAR_SALE_PRICE_INVALID'));
    }

    await this.ensureReferencesExist(dto.car_type_id, dto.location_id);

    const createdId = await this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(cars)
        .values({
          name: dto.name.trim(),
          brand: dto.brand?.trim() || 'Other',
          description: dto.description.trim(),
          thumbnailUrl: dto.thumbnail_url.trim(),
          steering: dto.steering.trim(),
          gasoline: dto.gasoline,
          capacity: dto.capacity,
          price: dto.price,
          salePrice,
          carTypeId: dto.car_type_id,
          locationId: dto.location_id,
          isPopular: dto.is_popular ?? false,
          isRecommended: dto.is_recommended ?? false,
          isAvailable: dto.is_available ?? true,
        })
        .returning({ id: cars.id });

      const galleryItems =
        dto.images && dto.images.length > 0
          ? dto.images.map((img, index) => ({
              carId: inserted.id,
              imageUrl: img.image_url.trim(),
              title: img.title?.trim() ?? '',
              content: img.content?.trim() ?? '',
              sortOrder: img.sort_order ?? index + 1,
            }))
          : [
              {
                carId: inserted.id,
                imageUrl: dto.thumbnail_url.trim(),
                title: dto.name.trim(),
                content: dto.description.trim(),
                sortOrder: 1,
              },
            ];

      await tx.insert(carImages).values(galleryItems);
      return inserted.id;
    });

    return this.findOne(createdId);
  }

  async update(id: number, dto: UpdateCarDto) {
    const [existing] = await this.db.select().from(cars).where(eq(cars.id, id)).limit(1);

    if (!existing) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id }));
    }

    const nextPrice = dto.price ?? existing.price;
    const nextSalePrice = dto.sale_price ?? existing.salePrice;
    if (nextSalePrice > 0 && nextSalePrice > nextPrice) {
      throw new BadRequestException(t('CAR_SALE_PRICE_INVALID'));
    }

    await this.ensureReferencesExist(dto.car_type_id, dto.location_id);

    await this.db.transaction(async (tx) => {
      const updateFields: Partial<typeof cars.$inferInsert> = {};

      if (dto.name !== undefined) updateFields.name = dto.name.trim();
      if (dto.brand !== undefined) updateFields.brand = dto.brand.trim();
      if (dto.description !== undefined) updateFields.description = dto.description.trim();
      if (dto.thumbnail_url !== undefined) updateFields.thumbnailUrl = dto.thumbnail_url.trim();
      if (dto.steering !== undefined) updateFields.steering = dto.steering.trim();
      if (dto.gasoline !== undefined) updateFields.gasoline = dto.gasoline;
      if (dto.capacity !== undefined) updateFields.capacity = dto.capacity;
      if (dto.price !== undefined) updateFields.price = dto.price;
      if (dto.sale_price !== undefined) updateFields.salePrice = dto.sale_price;
      if (dto.car_type_id !== undefined) updateFields.carTypeId = dto.car_type_id;
      if (dto.location_id !== undefined) updateFields.locationId = dto.location_id;
      if (dto.is_popular !== undefined) updateFields.isPopular = dto.is_popular;
      if (dto.is_recommended !== undefined) updateFields.isRecommended = dto.is_recommended;
      if (dto.is_available !== undefined) updateFields.isAvailable = dto.is_available;

      if (Object.keys(updateFields).length > 0) {
        await tx.update(cars).set(updateFields).where(eq(cars.id, id));
      }

      if (dto.images !== undefined) {
        await tx.delete(carImages).where(eq(carImages.carId, id));
        if (dto.images.length > 0) {
          await tx.insert(carImages).values(
            dto.images.map((img, index) => ({
              carId: id,
              imageUrl: img.image_url.trim(),
              title: img.title?.trim() ?? '',
              content: img.content?.trim() ?? '',
              sortOrder: img.sort_order ?? index + 1,
            })),
          );
        }
      }
    });

    return this.findOne(id);
  }

  async remove(id: number) {
    const [existing] = await this.db
      .select({ id: cars.id, name: cars.name })
      .from(cars)
      .where(eq(cars.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('CAR_NOT_FOUND', { id }));
    }

    const [linkedOrder] = await this.db
      .select({ id: orderItems.id })
      .from(orderItems)
      .where(eq(orderItems.carId, id))
      .limit(1);

    if (linkedOrder) {
      await this.db.update(cars).set({ isAvailable: false }).where(eq(cars.id, id));
      return {
        message: t('CAR_SOFT_DELETED'),
        data: { id, deleted_mode: 'soft', is_available: false },
      };
    }

    await this.db.delete(cars).where(eq(cars.id, id));

    return {
      message: 'Success',
      data: { id, deleted_mode: 'hard' },
    };
  }

  private async ensureReferencesExist(carTypeId?: number, locationId?: number) {
    if (carTypeId !== undefined) {
      const [typeRow] = await this.db
        .select({ id: carTypes.id })
        .from(carTypes)
        .where(eq(carTypes.id, carTypeId))
        .limit(1);
      if (!typeRow) {
        throw new BadRequestException(t('CAR_TYPE_NOT_FOUND', { id: carTypeId }));
      }
    }

    if (locationId !== undefined) {
      const [locRow] = await this.db
        .select({ id: locations.id })
        .from(locations)
        .where(eq(locations.id, locationId))
        .limit(1);
      if (!locRow) {
        throw new BadRequestException(t('CAR_LOCATION_NOT_FOUND', { id: locationId }));
      }
    }
  }
}
