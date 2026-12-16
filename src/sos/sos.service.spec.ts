import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { CloudinaryService } from '../common/cloudinary.service.js';
import type { DrizzleDB } from '../database/database.module.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import { SosService } from './sos.service.js';

describe('SosService', () => {
  it('rejects creating an SOS request if the order is not paid', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              {
                id: 10,
                code: 'ORD-10',
                userId: 'user-1',
                status: 'pending',
                phoneNumber: '0901234567',
                customerName: 'Nguyen Van A',
              },
            ]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new SosService(dbMock);
    await expect(
      service.createSos('user-1', 10, { issue_type: 'flat_tire' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates an SOS request with photo, emits SSE sos_alert, and notifies all active admins', async () => {
    const now = new Date('2026-12-16T09:50:00.000Z');
    const uploadCarImage = vi.fn().mockResolvedValue({
      filename: 'sos-1',
      path: 'https://res.cloudinary.com/demo/sos-1.jpg',
      url: 'https://res.cloudinary.com/demo/sos-1.jpg',
    });
    const cloudinaryMock = { uploadCarImage } as unknown as CloudinaryService;

    const emitEventToUsers = vi.fn();
    const createNotif = vi.fn().mockResolvedValue(undefined);
    const notifMock = {
      emitEventToUsers,
      create: createNotif,
    } as unknown as NotificationsService;

    const dbMock = {
      select: vi
        .fn()
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: 10,
                  code: 'ORD-10',
                  userId: 'user-1',
                  status: 'paid',
                  phoneNumber: '0901234567',
                  customerName: 'Nguyen Van A',
                },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([{ carId: 3, carName: 'Toyota Fortuner' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ id: 'admin-1' }]),
          }),
        }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: 1,
              orderId: 10,
              userId: 'user-1',
              carId: 3,
              issueType: 'flat_tire',
              description: 'Flat rear tire',
              latitude: 16.0544,
              longitude: 108.2428,
              address: 'My Khe Beach',
              phoneNumber: '0901234567',
              photoUrl: 'https://res.cloudinary.com/demo/sos-1.jpg',
              status: 'open',
              adminNote: null,
              resolvedAt: null,
              createdAt: now,
              updatedAt: now,
            },
          ]),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new SosService(dbMock, cloudinaryMock, notifMock);
    const fakeFile = {
      originalname: 'tire.jpg',
      mimetype: 'image/jpeg',
      size: 100,
      buffer: Buffer.from([1, 2, 3]),
    } as Express.Multer.File;

    const result = await service.createSos(
      'user-1',
      10,
      {
        issue_type: 'flat_tire',
        description: 'Flat rear tire',
        latitude: 16.0544,
        longitude: 108.2428,
        address: 'My Khe Beach',
      },
      fakeFile,
    );

    expect(result.data.id).toBe(1);
    expect(result.data.photo_url).toBe('https://res.cloudinary.com/demo/sos-1.jpg');
    expect(result.data.status).toBe('open');
    expect(uploadCarImage).toHaveBeenCalledTimes(1);
    expect(emitEventToUsers).toHaveBeenCalledWith(
      ['admin-1'],
      'sos_alert',
      expect.objectContaining({ id: 1, order_code: 'ORD-10' }),
    );
    expect(createNotif).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'admin-1',
        type: 'sos_alert',
        link: '/admin/sos',
      }),
    );
  });

  it('updates SOS status to resolved, sets resolved_at, and notifies customer via SSE & notification', async () => {
    const now = new Date('2026-12-16T09:55:00.000Z');
    const emitEventToUsers = vi.fn();
    const createNotif = vi.fn().mockResolvedValue(undefined);
    const notifMock = {
      emitEventToUsers,
      create: createNotif,
    } as unknown as NotificationsService;

    const existingSos = {
      id: 1,
      orderId: 10,
      userId: 'user-1',
      carId: 3,
      issueType: 'flat_tire' as const,
      description: 'Flat rear tire',
      latitude: 16.0544,
      longitude: 108.2428,
      address: 'My Khe Beach',
      phoneNumber: '0901234567',
      photoUrl: null,
      status: 'dispatched' as const,
      adminNote: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([
                    {
                      sos: existingSos,
                      orderCode: 'ORD-10',
                      customerName: 'Nguyen Van A',
                      customerEmail: 'a@example.com',
                      carName: 'Toyota Fortuner',
                    },
                  ]),
                }),
              }),
            }),
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              {
                ...existingSos,
                status: 'resolved',
                adminNote: 'Đã thay lốp xong.',
                resolvedAt: now,
              },
            ]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new SosService(dbMock, undefined, notifMock);
    const result = await service.adminUpdateSosStatus(1, {
      status: 'resolved',
      admin_note: 'Đã thay lốp xong.',
    });

    expect(result.data.status).toBe('resolved');
    expect(result.data.resolved_at).toBe(now.toISOString());
    expect(emitEventToUsers).toHaveBeenCalledWith(
      ['user-1'],
      'sos_updated',
      expect.objectContaining({ id: 1, status: 'resolved' }),
    );
    expect(createNotif).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'sos_updated',
        link: '/orders/10',
      }),
    );
  });

  it('throws NotFoundException when updating a non-existent SOS request', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            innerJoin: vi.fn().mockReturnValue({
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue([]),
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new SosService(dbMock);
    await expect(
      service.adminUpdateSosStatus(999, { status: 'dispatched' }),
    ).rejects.toThrow(NotFoundException);
  });
});
