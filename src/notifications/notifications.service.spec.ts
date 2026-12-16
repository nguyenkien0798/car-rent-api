import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { DrizzleDB } from '../database/database.module.js';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  it('lists notifications with unread_count and pagination', async () => {
    const createdAt = new Date('2026-12-16T02:00:00.000Z');
    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ total: 2 }]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ total: 1 }]),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({
                  offset: vi.fn().mockResolvedValue([
                    {
                      id: 5,
                      userId: 'user-uuid-1',
                      type: 'order_created',
                      title: 'Order ORD-1 created',
                      message: 'Your order has been created.',
                      link: '/orders/1',
                      isRead: false,
                      createdAt,
                    },
                  ]),
                }),
              }),
            }),
          }),
        }),
    } as unknown as DrizzleDB;

    const service = new NotificationsService(dbMock);
    const result = await service.findAllByUser('user-uuid-1', { page: 1, limit: 15 });

    expect(result.message).toBe('Success');
    expect(result.data.unread_count).toBe(1);
    expect(result.data.pagination).toEqual({ total: 2, limit: 15, offset: 1 });
    expect(result.data.items[0]).toEqual({
      id: 5,
      type: 'order_created',
      title: 'Order ORD-1 created',
      message: 'Your order has been created.',
      link: '/orders/1',
      is_read: false,
      created_at: createdAt.toISOString(),
    });
  });

  it('marks a notification as read and throws 404 when not found', async () => {
    const createdAt = new Date('2026-12-16T02:00:00.000Z');
    const dbMockFound = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              {
                id: 5,
                userId: 'user-uuid-1',
                type: 'order_created',
                title: 'Order ORD-1 created',
                message: 'Body',
                link: '/orders/1',
                isRead: true,
                createdAt,
              },
            ]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const serviceFound = new NotificationsService(dbMockFound);
    const res = await serviceFound.markAsRead('user-uuid-1', 5);
    expect(res.data.is_read).toBe(true);

    const dbMockMissing = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const serviceMissing = new NotificationsService(dbMockMissing);
    await expect(serviceMissing.markAsRead('user-uuid-1', 999)).rejects.toThrow(NotFoundException);
  });

  it('marks all notifications as read', async () => {
    const whereFn = vi.fn().mockResolvedValue(undefined);
    const dbMock = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: whereFn,
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new NotificationsService(dbMock);
    const res = await service.markAllAsRead('user-uuid-1');

    expect(res).toEqual({ message: 'Success', data: { unread_count: 0 } });
    expect(whereFn).toHaveBeenCalledTimes(1);
  });

  it('pushes real-time SSE notification event to subscribed user streams on create', async () => {
    const createdAt = new Date('2026-12-16T07:00:00.000Z');
    const dbMock = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: 99,
              userId: 'user-uuid-1',
              type: 'kyc_approved',
              title: 'KYC Approved',
              message: 'Your ID has been verified.',
              link: '/profile',
              isRead: false,
              createdAt,
            },
          ]),
        }),
      }),
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([{ total: 3 }]),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new NotificationsService(dbMock);
    const events: { type?: string; data: unknown }[] = [];
    const sub = service.streamForUser('user-uuid-1').subscribe((ev) => {
      events.push({ type: ev.type, data: ev.data });
    });

    await service.create({
      userId: 'user-uuid-1',
      type: 'kyc_approved',
      title: 'KYC Approved',
      message: 'Your ID has been verified.',
      link: '/profile',
    });

    sub.unsubscribe();
    service.beforeApplicationShutdown();

    expect(events[0]?.type).toBe('connected');
    expect(events[1]?.type).toBe('notification');
    expect(events[1]?.data).toEqual({
      unread_count: 3,
      notification: {
        id: 99,
        type: 'kyc_approved',
        title: 'KYC Approved',
        message: 'Your ID has been verified.',
        link: '/profile',
        is_read: false,
        created_at: createdAt.toISOString(),
      },
    });
  });
});
