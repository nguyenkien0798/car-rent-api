import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { CloudinaryService } from '../common/cloudinary.service.js';
import type { DrizzleDB } from '../database/database.module.js';
import { CarsService } from './cars.service.js';

const cloudinaryMock = {
  uploadCarImage: vi.fn(),
  deleteImage: vi.fn(),
} as unknown as CloudinaryService;

describe('CarsService', () => {
  it('returns car detail with images in frontend snake_case shape', async () => {
    const carRow = {
      id: 1,
      name: 'Nissan GT - R',
      brand: 'Nissan',
      description: 'Sports car',
      steering: 'Manual',
      gasoline: 80,
      price: 100,
      salePrice: 80,
      avgRating: 4.7,
      capacity: 2,
      carType: 'Sport',
      locationId: 1,
      thumbnailUrl: '/images/rental_car_2.png',
    };

    const imageRows = [
      {
        imageUrl: '/images/rental_car_2.png',
        title: 'Hero',
        content: 'Sports car',
      },
    ];

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([carRow]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockResolvedValue(imageRows),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.findOne(1);

    expect(result.message).toBe('Success');
    expect(result.data.brand).toBe('Nissan');
    expect(result.data.car_type).toBe('Sport');
    expect(result.data.sale_price).toBe(80);
    expect(result.data.is_favorite).toBe(false);
    expect(result.data.images).toHaveLength(1);
    expect(result.data.images[0].image_url).toBe('/images/rental_car_2.png');
  });

  it('throws NotFoundException when car does not exist', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
  });

  it('throws BadRequestException when sale_price exceeds price on create', async () => {
    const dbMock = {} as unknown as DrizzleDB;
    const service = new CarsService(dbMock, cloudinaryMock);

    await expect(
      service.create({
        name: 'Test Car',
        description: 'Test description',
        thumbnail_url: '/uploads/cars/test.jpg',
        steering: 'Automatic',
        gasoline: 70,
        capacity: 4,
        price: 100,
        sale_price: 120,
        car_type_id: 1,
        location_id: 1,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('soft-disables a car on remove when it has existing rental orders', async () => {
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ id: 1, name: 'Nissan GT - R' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ id: 99 }]),
            }),
          }),
        }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.remove(1);

    expect(result.data.deleted_mode).toBe('soft');
    expect(result.data.is_available).toBe(false);
  });

  it('favorites a car idempotently for a user', async () => {
    const onConflictDoNothing = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn().mockReturnValue({ onConflictDoNothing });
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 1 }]),
          }),
        }),
      }),
      insert: vi.fn().mockReturnValue({ values }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.favoriteCar('user-uuid-1', 1);

    expect(result).toEqual({
      message: 'Success',
      data: { car_id: 1, is_favorite: true },
    });
    expect(values).toHaveBeenCalledWith({ userId: 'user-uuid-1', carId: 1 });
    expect(onConflictDoNothing).toHaveBeenCalledTimes(1);
  });

  it('throws NotFoundException when favoriting a non-existent car', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    await expect(service.favoriteCar('user-uuid-1', 999)).rejects.toThrow(NotFoundException);
  });

  it('unfavorites a car for a user', async () => {
    const whereDelete = vi.fn().mockResolvedValue(undefined);
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 1 }]),
          }),
        }),
      }),
      delete: vi.fn().mockReturnValue({ where: whereDelete }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.unfavoriteCar('user-uuid-1', 1);

    expect(result).toEqual({
      message: 'Success',
      data: { car_id: 1, is_favorite: false },
    });
    expect(whereDelete).toHaveBeenCalledTimes(1);
  });

  it('lists favorite cars for a user with pagination', async () => {
    const now = new Date('2026-12-09T03:00:00.000Z');
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([{ total: 1 }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockReturnValue({
                  orderBy: vi.fn().mockReturnValue({
                    limit: vi.fn().mockReturnValue({
                      offset: vi.fn().mockResolvedValue([
                        {
                          id: 1,
                          name: 'Nissan GT - R',
                          brand: 'Nissan',
                          thumbnailUrl: 'https://res.cloudinary.com/demo/image/upload/gtr.jpg',
                          steering: 'Manual',
                          gasoline: 80,
                          price: 100,
                          salePrice: 80,
                          capacity: 2,
                          typeName: 'Sport',
                          updatedAt: now,
                          favoritedAt: now,
                        },
                      ]),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.findFavorites('user-uuid-1', { page: 1, limit: 10 });

    expect(result.message).toBe('Success');
    expect(result.data.pagination).toEqual({ total: 1, limit: 10, offset: 1 });
    expect(result.data.items).toHaveLength(1);
    expect(result.data.items[0].is_favorite).toBe(true);
    expect(result.data.items[0].brand).toBe('Nissan');
    expect(result.data.items[0].favorited_at).toBe(now.toISOString());
  });

  it('returns car filter tags including brands', async () => {
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            leftJoin: vi.fn().mockReturnValue({
              groupBy: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockResolvedValue([{ id: 1, name: 'Sport', total: 4 }]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              groupBy: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockResolvedValue([
                  { name: 'Honda', total: 2 },
                  { name: 'Toyota', total: 2 },
                ]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              groupBy: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockResolvedValue([{ capacity: 4, total: 6 }]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ min: 64, max: 195 }]),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.getCarTags();

    expect(result.message).toBe('Success');
    expect(result.data.brands).toEqual([
      { name: 'Honda', total: 2 },
      { name: 'Toyota', total: 2 },
    ]);
  });

  it('returns sorted booked date ranges for a car within [from, to]', async () => {
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ id: 1 }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([
                { pickupDate: '2026-12-25', dropoffDate: '2026-12-27' },
                { pickupDate: '12/20/2026', dropoffDate: '12/22/2026' },
                { pickupDate: '2026-10-01', dropoffDate: '2026-10-03' },
              ]),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new CarsService(dbMock, cloudinaryMock);
    const result = await service.getCarAvailability(1, {
      from: '2026-12-01',
      to: '2026-12-31',
    });

    expect(result).toEqual({
      message: 'Success',
      data: {
        car_id: 1,
        booked_ranges: [
          { pickup_date: '2026-12-20', dropoff_date: '2026-12-22' },
          { pickup_date: '2026-12-25', dropoff_date: '2026-12-27' },
        ],
      },
    });
  });
});
