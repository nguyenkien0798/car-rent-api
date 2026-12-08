import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DrizzleDB } from '../database/database.module.js';
import { OrdersService } from './orders.service.js';
import type { PaypalService } from './paypal.service.js';

function createPaypalServiceMock(): PaypalService {
  return {
    getMode: vi.fn().mockReturnValue('sandbox'),
    createOrder: vi.fn().mockResolvedValue({
      id: 'PAYPAL-SANDBOX-ORDER-123',
      status: 'CREATED',
      approveUrl: 'https://www.sandbox.paypal.com/checkoutnow?token=PAYPAL-SANDBOX-ORDER-123',
    }),
    captureOrder: vi.fn().mockResolvedValue({
      id: 'PAYPAL-SANDBOX-ORDER-123',
      status: 'COMPLETED',
    }),
  } as unknown as PaypalService;
}

describe('OrdersService', () => {
  it('previews order subtotal and total with a percentage coupon', async () => {
    const carRow = {
      id: 1,
      name: 'Nissan GT - R',
      thumbnailUrl: '/images/rental_car_2.png',
      price: 100,
      salePrice: 80,
      avgRating: 4.7,
    };

    const couponRow = {
      id: 1,
      code: 'MORENT10',
      type: 'percent' as const,
      amount: 10,
      quantity: 50,
      isActive: true,
      expiresAt: null,
    };

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([carRow]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([couponRow]),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    const result = await service.preview({
      items: [
        {
          id: 1,
          pickup_date: '07/12/2026',
          dropoff_date: '07/14/2026',
        },
      ],
      coupon_code: 'morent10',
    });

    expect(result.message).toBe('Success');
    expect(result.data.subtotal).toBe(160);
    expect(result.data.total).toBe(144);
    expect(result.data.coupons.code).toBe('MORENT10');
  });

  it('throws BadRequestException with COUPON-0404 for invalid coupon', async () => {
    const carRow = {
      id: 1,
      name: 'Nissan GT - R',
      thumbnailUrl: '/images/rental_car_2.png',
      price: 100,
      salePrice: 80,
      avgRating: 4.7,
    };

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([carRow]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());

    await expect(
      service.preview({
        items: [{ id: 1 }],
        coupon_code: 'INVALID',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws NotFoundException when previewing a missing car', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());

    await expect(service.preview({ items: [{ id: 999 }] })).rejects.toThrow(NotFoundException);
  });

  it('captures PayPal sandbox order before marking order as paid', async () => {
    const existingOrder = {
      id: 10,
      code: 'ORD-20261207-ABC123',
      userId: 'user-1',
      paymentMethodId: 1,
      paymentOrderId: 'PAYPAL-SANDBOX-ORDER-123',
      status: 'pending' as const,
    };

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

    const paypalMock = createPaypalServiceMock();
    const service = new OrdersService(dbMock, paypalMock);

    const result = await service.capturePayment('user-1', 'PAYPAL-SANDBOX-ORDER-123');

    expect(paypalMock.captureOrder).toHaveBeenCalledWith('PAYPAL-SANDBOX-ORDER-123');
    expect(result.data.status).toBe('paid');
  });
});
