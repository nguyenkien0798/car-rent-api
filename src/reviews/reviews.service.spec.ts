import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import type { DrizzleDB } from '../database/database.module.js';
import { ReviewsService } from './reviews.service.js';

const regularUser: AuthenticatedUser = {
  id: 'user-uuid-1',
  email: 'user1@example.com',
  role: 'user',
};

const otherUser: AuthenticatedUser = {
  id: 'user-uuid-2',
  email: 'user2@example.com',
  role: 'user',
};

const adminUser: AuthenticatedUser = {
  id: 'admin-uuid-1',
  email: 'admin@example.com',
  role: 'admin',
};

describe('ReviewsService', () => {
  it('throws ForbiddenException when user has not rented and paid for the car', async () => {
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
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([]),
              }),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);

    await expect(
      service.create('user-uuid-1', {
        car_id: 1,
        rating: 5,
        content: 'Great car!',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates a review and updates avgRating when user has a paid rental order for the car', async () => {
    const createdAt = new Date('2026-12-09T03:00:00.000Z');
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
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([{ id: 42 }]),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                { fullName: 'Nguyen Van A', avatarUrl: 'https://example.com/a.png' },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ avg: 4.8 }]),
          }),
        }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: 10,
              carId: 1,
              userId: 'user-uuid-1',
              userName: 'Nguyen Van A',
              userJob: 'Engineer',
              avatarUrl: 'https://example.com/a.png',
              content: 'Smooth drive!',
              rating: 5,
              createdAt,
            },
          ]),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    const result = await service.create('user-uuid-1', {
      car_id: 1,
      rating: 5,
      content: 'Smooth drive!',
      user_job: 'Engineer',
    });

    expect(result.message).toBe('Success');
    expect(result.data.rating).toBe(5);
    expect(result.data.user_name).toBe('Nguyen Van A');
  });

  it('returns review eligibility based on paid rental order', async () => {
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
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([{ id: 99 }]),
              }),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    const result = await service.checkEligibility('user-uuid-1', 1);

    expect(result).toEqual({
      message: 'Success',
      data: {
        car_id: 1,
        can_review: true,
        has_rented: true,
      },
    });
  });

  it('throws NotFoundException on eligibility check when car does not exist', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    await expect(service.checkEligibility('user-uuid-1', 999)).rejects.toThrow(NotFoundException);
  });

  it('returns a single review by ID', async () => {
    const createdAt = new Date('2026-12-09T03:00:00.000Z');
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: 10,
                carId: 1,
                userId: 'user-uuid-1',
                userName: 'Nguyen Van A',
                userJob: 'Engineer',
                avatarUrl: 'https://example.com/a.png',
                content: 'Great!',
                rating: 5,
                createdAt,
              },
            ]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    const result = await service.findOne(10);

    expect(result.message).toBe('Success');
    expect(result.data.id).toBe(10);
    expect(result.data.car_id).toBe(1);
    expect(result.data.owner_id).toBe('user-uuid-1');
  });

  it('updates own review and recalculates car avgRating when rating changes', async () => {
    const createdAt = new Date('2026-12-09T03:00:00.000Z');
    const existing = {
      id: 10,
      carId: 1,
      userId: 'user-uuid-1',
      userName: 'Nguyen Van A',
      userJob: 'Engineer',
      avatarUrl: 'https://example.com/a.png',
      content: 'Old content',
      rating: 4,
      createdAt,
    };

    const carUpdateWhere = vi.fn().mockResolvedValue(undefined);
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([existing]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ avg: 5 }]),
          }),
        }),
      update: vi
        .fn()
        .mockReturnValueOnce({
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ ...existing, content: 'Updated!', rating: 5 }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          set: vi.fn().mockReturnValue({
            where: carUpdateWhere,
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    const result = await service.update(regularUser, 10, { content: 'Updated!', rating: 5 });

    expect(result.data.content).toBe('Updated!');
    expect(result.data.rating).toBe(5);
    expect(carUpdateWhere).toHaveBeenCalledTimes(1);
  });

  it('throws ForbiddenException when non-owner tries to update a review', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 10, carId: 1, userId: 'user-uuid-1' }]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    await expect(service.update(otherUser, 10, { content: 'Hacked' })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('throws BadRequestException when update payload is empty', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 10, carId: 1, userId: 'user-uuid-1' }]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    await expect(service.update(regularUser, 10, {})).rejects.toThrow(BadRequestException);
  });

  it('allows admin to delete any review and recalculates avgRating', async () => {
    const deleteWhere = vi.fn().mockResolvedValue(undefined);
    const carUpdateWhere = vi.fn().mockResolvedValue(undefined);
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ id: 10, carId: 1, userId: 'user-uuid-1' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ avg: 0 }]),
          }),
        }),
      delete: vi.fn().mockReturnValue({ where: deleteWhere }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: carUpdateWhere,
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    const result = await service.remove(adminUser, 10);

    expect(result).toEqual({ message: 'Success', data: { id: 10, car_id: 1 } });
    expect(deleteWhere).toHaveBeenCalledTimes(1);
    expect(carUpdateWhere).toHaveBeenCalledTimes(1);
  });

  it('throws ForbiddenException when non-owner tries to delete a review', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 10, carId: 1, userId: 'user-uuid-1' }]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new ReviewsService(dbMock);
    await expect(service.remove(otherUser, 10)).rejects.toThrow(ForbiddenException);
  });
});
