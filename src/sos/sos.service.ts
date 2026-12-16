import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, desc, eq } from 'drizzle-orm';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { CloudinaryService } from '../common/cloudinary.service.js';
import { t } from '../common/i18n/messages.js';
import { getRequestLang } from '../common/i18n/request-lang.context.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import {
  cars,
  orderItems,
  orders,
  sosRequests,
  users,
  type SosIssueType,
  type SosRequest,
  type SosStatus,
} from '../database/schema/index.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type {
  AdminListSosQueryDto,
  AdminUpdateSosStatusDto,
  CreateSosDto,
} from './dto/sos.dto.js';

@Injectable()
export class SosService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly cloudinaryService?: CloudinaryService,
    private readonly notificationsService?: NotificationsService,
  ) {}

  async createSos(
    userId: string,
    orderId: number,
    dto: CreateSosDto,
    file?: Express.Multer.File,
  ) {
    const [order] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!order) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    if (order.status !== 'paid') {
      throw new BadRequestException(t('SOS_ORDER_NOT_PAID'));
    }

    const [firstItem] = await this.db
      .select({ carId: orderItems.carId, carName: orderItems.carName })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .limit(1);

    if (!firstItem) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    let photoUrl: string | null = null;
    if (file) {
      if (!this.cloudinaryService) {
        throw new BadRequestException(t('AUTH_STORAGE_UNAVAILABLE'));
      }
      const uploaded = await this.cloudinaryService.uploadCarImage(file);
      photoUrl = uploaded.url;
    }

    const phoneNumber = dto.phone_number?.trim() || order.phoneNumber;

    const [created] = await this.db
      .insert(sosRequests)
      .values({
        orderId: order.id,
        userId,
        carId: firstItem.carId,
        issueType: dto.issue_type,
        description: dto.description?.trim() ?? '',
        latitude: dto.latitude ?? null,
        longitude: dto.longitude ?? null,
        address: dto.address?.trim() || null,
        phoneNumber,
        photoUrl,
        status: 'open',
      })
      .returning();

    const mapped = this.mapSos(created, {
      order_code: order.code,
      car_name: firstItem.carName,
      customer_name: order.customerName,
    });

    if (this.notificationsService) {
      const adminUsers = await this.db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'admin'), eq(users.isActive, true)));

      const adminIds = adminUsers.map((a) => a.id);
      const issueLabel = this.getIssueLabel(created.issueType);
      const alertTitle = t('NOTIF_SOS_ALERT_TITLE', { code: order.code });
      const alertBody = t('NOTIF_SOS_ALERT_BODY', {
        customer: order.customerName,
        phone: phoneNumber,
        car: firstItem.carName,
        issue: issueLabel,
      });

      this.notificationsService.emitEventToUsers(adminIds, 'sos_alert', mapped);

      for (const adminId of adminIds) {
        await this.notificationsService
          .create({
            userId: adminId,
            type: 'sos_alert',
            title: alertTitle,
            message: alertBody,
            link: '/admin/sos',
          })
          .catch(() => undefined);
      }
    }

    return {
      message: 'Success',
      data: mapped,
    };
  }

  async listOrderSos(user: AuthenticatedUser, orderId: number) {
    const whereOrder =
      user.role === 'admin'
        ? eq(orders.id, orderId)
        : and(eq(orders.id, orderId), eq(orders.userId, user.id));

    const [order] = await this.db
      .select({ id: orders.id, code: orders.code, customerName: orders.customerName })
      .from(orders)
      .where(whereOrder)
      .limit(1);

    if (!order) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    const rows = await this.db
      .select({
        sos: sosRequests,
        carName: cars.name,
      })
      .from(sosRequests)
      .innerJoin(cars, eq(sosRequests.carId, cars.id))
      .where(eq(sosRequests.orderId, order.id))
      .orderBy(desc(sosRequests.createdAt), desc(sosRequests.id));

    return {
      message: 'Success',
      data: rows.map(({ sos, carName }) =>
        this.mapSos(sos, {
          order_code: order.code,
          car_name: carName,
          customer_name: order.customerName,
        }),
      ),
    };
  }

  async adminListSos(query: AdminListSosQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * limit;

    const whereClause = query.status ? eq(sosRequests.status, query.status) : undefined;

    const [totalRows, rows] = await Promise.all([
      this.db.select({ total: count() }).from(sosRequests).where(whereClause),
      this.db
        .select({
          sos: sosRequests,
          orderCode: orders.code,
          customerName: orders.customerName,
          customerEmail: users.email,
          carName: cars.name,
        })
        .from(sosRequests)
        .innerJoin(orders, eq(sosRequests.orderId, orders.id))
        .innerJoin(cars, eq(sosRequests.carId, cars.id))
        .innerJoin(users, eq(sosRequests.userId, users.id))
        .where(whereClause)
        .orderBy(desc(sosRequests.createdAt), desc(sosRequests.id))
        .limit(limit)
        .offset(offset),
    ]);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) =>
          this.mapSos(row.sos, {
            order_code: row.orderCode,
            car_name: row.carName,
            customer_name: row.customerName,
            customer_email: row.customerEmail,
          }),
        ),
        pagination: {
          total: Number(totalRows[0]?.total ?? 0),
          limit,
          offset,
        },
      },
    };
  }

  async adminUpdateSosStatus(sosId: number, dto: AdminUpdateSosStatusDto) {
    const [existing] = await this.db
      .select({
        sos: sosRequests,
        orderCode: orders.code,
        customerName: orders.customerName,
        customerEmail: users.email,
        carName: cars.name,
      })
      .from(sosRequests)
      .innerJoin(orders, eq(sosRequests.orderId, orders.id))
      .innerJoin(cars, eq(sosRequests.carId, cars.id))
      .innerJoin(users, eq(sosRequests.userId, users.id))
      .where(eq(sosRequests.id, sosId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('SOS_NOT_FOUND', { id: sosId }));
    }

    const adminNote =
      dto.admin_note !== undefined ? dto.admin_note.trim() || null : existing.sos.adminNote;
    const resolvedAt = dto.status === 'resolved' ? new Date() : null;

    const [updated] = await this.db
      .update(sosRequests)
      .set({
        status: dto.status,
        adminNote,
        resolvedAt,
      })
      .where(eq(sosRequests.id, sosId))
      .returning();

    const mapped = this.mapSos(updated, {
      order_code: existing.orderCode,
      car_name: existing.carName,
      customer_name: existing.customerName,
      customer_email: existing.customerEmail,
    });

    if (this.notificationsService) {
      const statusLabel = this.getStatusLabel(updated.status);
      const noteText = adminNote ? ` ${adminNote}` : '';
      this.notificationsService.emitEventToUsers([updated.userId], 'sos_updated', mapped);
      await this.notificationsService
        .create({
          userId: updated.userId,
          type: 'sos_updated',
          title: t('NOTIF_SOS_UPDATED_TITLE', { code: existing.orderCode }),
          message: t('NOTIF_SOS_UPDATED_BODY', { status: statusLabel, note: noteText }),
          link: `/orders/${updated.orderId}`,
        })
        .catch(() => undefined);
    }

    return {
      message: 'Success',
      data: mapped,
    };
  }

  private mapSos(
    row: SosRequest,
    extra?: {
      order_code?: string;
      car_name?: string;
      customer_name?: string;
      customer_email?: string;
    },
  ) {
    return {
      id: row.id,
      order_id: row.orderId,
      user_id: row.userId,
      car_id: row.carId,
      ...(extra?.order_code !== undefined ? { order_code: extra.order_code } : {}),
      ...(extra?.car_name !== undefined ? { car_name: extra.car_name } : {}),
      ...(extra?.customer_name !== undefined ? { customer_name: extra.customer_name } : {}),
      ...(extra?.customer_email !== undefined ? { customer_email: extra.customer_email } : {}),
      issue_type: row.issueType,
      description: row.description,
      latitude: row.latitude,
      longitude: row.longitude,
      address: row.address,
      phone_number: row.phoneNumber,
      photo_url: row.photoUrl,
      status: row.status,
      admin_note: row.adminNote,
      resolved_at: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      created_at: row.createdAt.toISOString(),
      updated_at: row.updatedAt.toISOString(),
    };
  }

  private getIssueLabel(issue: SosIssueType): string {
    const lang = getRequestLang();
    const map: Record<SosIssueType, { vi: string; en: string }> = {
      flat_tire: { vi: 'Thủng lốp', en: 'Flat tire' },
      dead_battery: { vi: 'Hết ắc quy', en: 'Dead battery' },
      accident: { vi: 'Tai nạn / va chạm', en: 'Accident' },
      engine_failure: { vi: 'Hỏng động cơ', en: 'Engine failure' },
      out_of_fuel: { vi: 'Hết nhiên liệu', en: 'Out of fuel' },
      other: { vi: 'Sự cố khác', en: 'Other issue' },
    };
    return map[issue][lang];
  }

  private getStatusLabel(status: SosStatus): string {
    const lang = getRequestLang();
    const map: Record<SosStatus, { vi: string; en: string }> = {
      open: { vi: 'Đang tiếp nhận', en: 'Open' },
      dispatched: { vi: 'Đội cứu hộ đang tới', en: 'Dispatched' },
      resolved: { vi: 'Đã hoàn tất hỗ trợ', en: 'Resolved' },
    };
    return map[status][lang];
  }
}
