import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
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

  it('cancels an open order by ID and restores coupon quantity if used', async () => {
    const existingOrder = {
      id: 12,
      code: 'ORD-12',
      userId: 'user-1',
      status: 'open',
      couponCode: 'MORENT10',
      total: 80,
    };

    const couponRestoreWhere = vi.fn().mockResolvedValue(undefined);
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([existingOrder]),
          }),
        }),
      }),
      update: vi
        .fn()
        .mockReturnValueOnce({
          set: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ ...existingOrder, status: 'cancelled' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          set: vi.fn().mockReturnValue({
            where: couponRestoreWhere,
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    const result = await service.cancelOrder('user-1', 12);

    expect(result).toEqual({
      message: 'Success',
      data: { id: 12, code: 'ORD-12', status: 'cancelled' },
    });
    expect(couponRestoreWhere).toHaveBeenCalledTimes(1);
  });

  it('rejects cancelling an already paid order', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 12, code: 'ORD-12', status: 'paid' }]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    await expect(service.cancelOrder('user-1', 12)).rejects.toThrow(BadRequestException);
  });

  it('throws ConflictException when creating an order overlapping an active booking', async () => {
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              {
                id: 1,
                name: 'Toyota Fortuner',
                thumbnailUrl: 'https://res.cloudinary.com/demo/car.jpg',
                price: 100,
                salePrice: 0,
              },
            ]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ id: 1, name: 'Da Nang' }]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([
                {
                  carId: 1,
                  pickupDate: '2026-12-20',
                  dropoffDate: '2026-12-22',
                },
              ]),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    await expect(
      service.create('user-1', {
        customer_name: 'Nguyen Van A',
        phone_number: '0901234567',
        address: '123 Street',
        city: 'Da Nang',
        payment_method_id: 2,
        items: [
          {
            id: 1,
            pickup_location_id: '1',
            pickup_date: '2026-12-21',
            dropoff_location_id: '1',
            dropoff_date: '2026-12-23',
          },
        ],
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('acquires FOR UPDATE lock inside transaction and rejects concurrent booking conflict', async () => {
    const forUpdateFn = vi.fn().mockResolvedValue([{ id: 1 }]);
    const txInsertFn = vi.fn();

    const txMock = {
      select: vi
        .fn()
        // 1) SELECT id FROM cars WHERE id IN (...) ORDER BY id ASC FOR UPDATE
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                for: forUpdateFn,
              }),
            }),
          }),
        })
        // 2) Re-check inside locked transaction now sees a concurrent user's booking
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([
                {
                  carId: 1,
                  pickupDate: '2026-12-20',
                  dropoffDate: '2026-12-22',
                },
              ]),
            }),
          }),
        }),
      insert: txInsertFn,
    };

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              {
                id: 1,
                name: 'Toyota Fortuner',
                thumbnailUrl: 'https://res.cloudinary.com/demo/car.jpg',
                price: 100,
                salePrice: 0,
              },
            ]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ id: 1, name: 'Da Nang' }]),
          }),
        })
        // Fast pre-check sees NO booking yet (simulating race condition!)
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      transaction: vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());

    await expect(
      service.create('user-2', {
        customer_name: 'Tran Van B',
        phone_number: '0909876543',
        address: '456 Street',
        city: 'Da Nang',
        payment_method_id: 2,
        items: [
          {
            id: 1,
            pickup_location_id: '1',
            pickup_date: '2026-12-21',
            dropoff_location_id: '1',
            dropoff_date: '2026-12-23',
          },
        ],
      }),
    ).rejects.toThrow(ConflictException);

    expect(forUpdateFn).toHaveBeenCalledWith('update');
    expect(txInsertFn).not.toHaveBeenCalled();
  });

  it('returns VietQR transfer info and QR URL for order owner', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: 15,
                code: 'ORD-20261216-ABC123',
                userId: 'user-1',
                status: 'pending',
                total: 100,
              },
            ]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    const result = await service.getVietQrForOrder(
      { id: 'user-1', email: 'u@example.com', role: 'user' },
      15,
    );

    expect(result.data.transfer_content).toBe('RENTGO ORD-20261216-ABC123');
    expect(result.data.qr_image_url).toContain('https://img.vietqr.io/image/');
    expect(result.data.amount).toBeGreaterThan(0);
  });

  it('computes loyalty tier correctly from points in getLoyaltyProfile', async () => {
    const now = new Date('2026-12-16T08:00:00.000Z');
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ loyaltyPoints: 1500 }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([
                  {
                    id: 1,
                    orderId: 10,
                    points: 1500,
                    type: 'earn',
                    description: 'Earned 1500 points',
                    createdAt: now,
                  },
                ]),
              }),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    const result = await service.getLoyaltyProfile('user-1');

    expect(result.data.points).toBe(1500);
    expect(result.data.tier).toBe('silver');
    expect(result.data.history).toHaveLength(1);
  });

  it('rejects extending a paid order when new dates conflict with another booking', async () => {
    const forUpdateFn = vi.fn().mockResolvedValue([{ id: 1 }]);
    const txMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                for: forUpdateFn,
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([
                { carId: 1, pickupDate: '2026-12-23', dropoffDate: '2026-12-25' },
              ]),
            }),
          }),
        }),
    };

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                { id: 12, code: 'ORD-12', userId: 'user-1', status: 'paid', subtotal: 200, addonsTotal: 0, total: 200 },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              { id: 100, orderId: 12, carId: 1, price: 100, salePrice: 0, pickupDate: '2026-12-20', dropoffDate: '2026-12-22' },
            ]),
          }),
        }),
      transaction: vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock());
    await expect(
      service.extendOrder('user-1', 12, { new_dropoff_date: '2026-12-24' }),
    ).rejects.toThrow(ConflictException);
    expect(forUpdateFn).toHaveBeenCalledWith('update');
  });

  it('pushes SSE chat_message event and notification when admin sends an order message', async () => {
    const now = new Date('2026-12-16T08:00:00.000Z');
    const emitEventToUsers = vi.fn();
    const createNotif = vi.fn().mockResolvedValue(undefined);
    const notifMock = {
      emitEventToUsers,
      create: createNotif,
    } as unknown as import('../notifications/notifications.service.js').NotificationsService;

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ id: 12, code: 'ORD-12', userId: 'customer-1' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ fullName: 'Admin', avatarUrl: null }]),
            }),
          }),
        }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: 55,
              orderId: 12,
              senderId: 'admin-1',
              senderRole: 'admin',
              content: 'Xe đã sẵn sàng tại cổng sân bay!',
              createdAt: now,
            },
          ]),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new OrdersService(dbMock, createPaypalServiceMock(), notifMock);
    const res = await service.sendOrderMessage(
      { id: 'admin-1', email: 'admin@admin.com', role: 'admin' },
      12,
      { content: 'Xe đã sẵn sàng tại cổng sân bay!' },
    );

    expect(res.data.id).toBe(55);
    expect(emitEventToUsers).toHaveBeenCalledWith(
      ['customer-1'],
      'chat_message',
      expect.objectContaining({ id: 55, content: 'Xe đã sẵn sàng tại cổng sân bay!' }),
    );
    expect(createNotif).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'customer-1',
        type: 'new_message',
        link: '/orders/12',
      }),
    );
  });
});
