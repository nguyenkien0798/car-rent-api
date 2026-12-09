import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import { cars, orderItems, orders, reviews, users, type Review } from '../database/schema/index.js';
import type {
  CreateReviewDto,
  ListMyReviewsQueryDto,
  ListReviewsQueryDto,
  UpdateReviewDto,
} from './dto/reviews.dto.js';

export interface CarReviewItemResponse {
  id: number;
  car_id: number;
  owner_id: string | null;
  user_id: number;
  avatar_url: string;
  user_name: string;
  user_job: string;
  content: string;
  rating: number;
  created_at: string;
}

export interface ListCarReviewsResponse {
  items: CarReviewItemResponse[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
  total_review: number;
}

@Injectable()
export class ReviewsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  async findByCar(
    query: ListReviewsQueryDto,
  ): Promise<{ message: string; data: ListCarReviewsResponse }> {
    const limit = query.limit ?? 4;
    const page = Math.max(1, query.offset ?? 1);
    const skip = (page - 1) * limit;

    const [totalRows, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(reviews)
        .where(eq(reviews.carId, query.car_id)),
      this.db
        .select()
        .from(reviews)
        .where(eq(reviews.carId, query.car_id))
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => this.mapReviewItem(row)),
        pagination: {
          total,
          limit,
          offset: page,
        },
        total_review: total,
      },
    };
  }

  async findByUser(
    userId: string,
    query: ListMyReviewsQueryDto,
  ): Promise<{ message: string; data: ListCarReviewsResponse }> {
    const limit = query.limit ?? 10;
    const page = Math.max(1, query.offset ?? 1);
    const skip = (page - 1) * limit;

    const whereClause =
      query.car_id !== undefined
        ? and(eq(reviews.userId, userId), eq(reviews.carId, query.car_id))
        : eq(reviews.userId, userId);

    const [totalRows, rows] = await Promise.all([
      this.db.select({ total: count() }).from(reviews).where(whereClause),
      this.db
        .select()
        .from(reviews)
        .where(whereClause)
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => this.mapReviewItem(row)),
        pagination: {
          total,
          limit,
          offset: page,
        },
        total_review: total,
      },
    };
  }

  async findOne(id: number): Promise<{ message: string; data: CarReviewItemResponse }> {
    const [existing] = await this.db
      .select()
      .from(reviews)
      .where(eq(reviews.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Review #${id} not found`);
    }

    return {
      message: 'Success',
      data: this.mapReviewItem(existing),
    };
  }

  async checkEligibility(userId: string, carId: number) {
    const [car] = await this.db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.id, carId))
      .limit(1);

    if (!car) {
      throw new NotFoundException(`Car #${carId} not found`);
    }

    const hasRented = await this.hasPaidRentalForCar(userId, carId);

    return {
      message: 'Success',
      data: {
        car_id: carId,
        can_review: hasRented,
        has_rented: hasRented,
      },
    };
  }

  async create(userId: string, dto: CreateReviewDto) {
    const [car] = await this.db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.id, dto.car_id))
      .limit(1);

    if (!car) {
      throw new NotFoundException(`Car #${dto.car_id} not found`);
    }

    const hasRented = await this.hasPaidRentalForCar(userId, dto.car_id);
    if (!hasRented) {
      throw new ForbiddenException('You can only review a car that you have rented and paid for');
    }

    const [user] = await this.db
      .select({ fullName: users.fullName, avatarUrl: users.avatarUrl })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const [created] = await this.db
      .insert(reviews)
      .values({
        carId: dto.car_id,
        userId,
        userName: user?.fullName ?? 'Customer',
        userJob: dto.user_job?.trim() || 'Customer',
        avatarUrl: user?.avatarUrl ?? '/images/avatar-default.png',
        content: dto.content.trim(),
        rating: dto.rating,
      })
      .returning();

    await this.recalculateCarAvgRating(dto.car_id);

    return {
      message: 'Success',
      data: this.mapReviewItem(created),
    };
  }

  async update(
    user: AuthenticatedUser,
    id: number,
    dto: UpdateReviewDto,
  ): Promise<{ message: string; data: CarReviewItemResponse }> {
    const [existing] = await this.db
      .select()
      .from(reviews)
      .where(eq(reviews.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Review #${id} not found`);
    }

    if (existing.userId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('You can only edit your own reviews');
    }

    const updateFields: Partial<typeof reviews.$inferInsert> = {};
    if (dto.content !== undefined) updateFields.content = dto.content.trim();
    if (dto.rating !== undefined) updateFields.rating = dto.rating;
    if (dto.user_job !== undefined) updateFields.userJob = dto.user_job.trim() || 'Customer';

    if (Object.keys(updateFields).length === 0) {
      throw new BadRequestException('At least one field (content, rating, or user_job) is required');
    }

    const [updated] = await this.db
      .update(reviews)
      .set(updateFields)
      .where(eq(reviews.id, id))
      .returning();

    if (dto.rating !== undefined) {
      await this.recalculateCarAvgRating(existing.carId);
    }

    return {
      message: 'Success',
      data: this.mapReviewItem(updated),
    };
  }

  async remove(user: AuthenticatedUser, id: number) {
    const [existing] = await this.db
      .select()
      .from(reviews)
      .where(eq(reviews.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Review #${id} not found`);
    }

    if (existing.userId !== user.id && user.role !== 'admin') {
      throw new ForbiddenException('You can only delete your own reviews');
    }

    await this.db.delete(reviews).where(eq(reviews.id, id));
    await this.recalculateCarAvgRating(existing.carId);

    return {
      message: 'Success',
      data: {
        id: existing.id,
        car_id: existing.carId,
      },
    };
  }

  private async hasPaidRentalForCar(userId: string, carId: number): Promise<boolean> {
    const [paidOrder] = await this.db
      .select({ id: orders.id })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(
        and(eq(orders.userId, userId), eq(orders.status, 'paid'), eq(orderItems.carId, carId)),
      )
      .limit(1);

    return Boolean(paidOrder);
  }

  private async recalculateCarAvgRating(carId: number): Promise<void> {
    const [avgRow] = await this.db
      .select({ avg: sql<number>`coalesce(round(avg(${reviews.rating})::numeric, 1), 0)::float` })
      .from(reviews)
      .where(eq(reviews.carId, carId));

    await this.db
      .update(cars)
      .set({ avgRating: Number(avgRow?.avg ?? 0) })
      .where(eq(cars.id, carId));
  }

  private mapReviewItem(row: Review): CarReviewItemResponse {
    return {
      id: row.id,
      car_id: row.carId,
      owner_id: row.userId ?? null,
      user_id: row.id,
      avatar_url: row.avatarUrl,
      user_name: row.userName,
      user_job: row.userJob,
      content: row.content,
      rating: row.rating,
      created_at: this.formatReviewDate(row.createdAt),
    };
  }

  private formatReviewDate(date: Date): string {
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }
}
