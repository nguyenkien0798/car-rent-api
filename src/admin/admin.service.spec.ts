import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DrizzleDB } from '../database/database.module.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { AdminService } from './admin.service.js';

describe('AdminService', () => {
  it('updates order status and creates a notification for the order owner', async () => {
    const existingOrder = {
      id: 7,
      code: 'ORD-2026-0007',
      userId: 'user-uuid-1',
      status: 'pending' as const,
    };

    const notifyCreate = vi.fn().mockResolvedValue(undefined);
    const notificationsMock = { create: notifyCreate } as unknown as NotificationsService;

    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([existingOrder]),
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([{ ...existingOrder, status: 'paid' }]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new AdminService(dbMock, notificationsMock);
    const result = await service.updateOrderStatus(7, { status: 'paid' });

    expect(result).toEqual({
      message: 'Success',
      data: { id: 7, code: 'ORD-2026-0007', status: 'paid' },
    });
    expect(notifyCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-uuid-1',
        link: '/orders/7',
      }),
    );
  });

  it('creates an uppercased coupon and maps unique violation 23505 to ConflictException', async () => {
    const now = new Date('2026-12-16T04:00:00.000Z');
    const dbMockOk = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: 1,
              code: 'RENTGO20',
              type: 'percent',
              amount: 20,
              minOrderAmount: 50,
              maxDiscount: 100,
              quantity: 100,
              usedCount: 0,
              isActive: true,
              expiresAt: null,
              createdAt: now,
            },
          ]),
        }),
      }),
    } as unknown as DrizzleDB;

    const serviceOk = new AdminService(dbMockOk);
    const created = await serviceOk.createCoupon({
      code: 'rentgo20',
      discount_type: 'percent',
      discount_value: 20,
      min_order_amount: 50,
      max_discount: 100,
      usage_limit: 100,
    });

    expect(created.data.code).toBe('RENTGO20');
    expect(created.data.discount_type).toBe('percent');

    const dbMockDup = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockRejectedValue({ cause: { code: '23505' } }),
        }),
      }),
    } as unknown as DrizzleDB;

    const serviceDup = new AdminService(dbMockDup);
    await expect(
      serviceDup.createCoupon({
        code: 'RENTGO20',
        discount_type: 'percent',
        discount_value: 20,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects percent coupon with discount_value > 100', async () => {
    const service = new AdminService({} as unknown as DrizzleDB);
    await expect(
      service.createCoupon({
        code: 'TOO_HIGH',
        discount_type: 'percent',
        discount_value: 150,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException when deleting a non-existent coupon', async () => {
    const dbMock = {
      delete: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new AdminService(dbMock);
    await expect(service.deleteCoupon(999)).rejects.toThrow(NotFoundException);
  });
});
