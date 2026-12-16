import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq } from 'drizzle-orm';
import { t } from '../common/i18n/messages.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import { notifications, type Notification } from '../database/schema/index.js';
import type { ListNotificationsQueryDto } from './dto/list-notifications-query.dto.js';

export interface NotificationItemResponse {
  id: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface CreateNotificationInput {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  async create(input: CreateNotificationInput): Promise<void> {
    await this.db.insert(notifications).values({
      userId: input.userId,
      type: input.type,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
    });
  }

  async findAllByUser(userId: string, query: ListNotificationsQueryDto) {
    const limit = query.limit ?? 15;
    const page = Math.max(1, query.page ?? 1);
    const skip = (page - 1) * limit;

    const [totalRows, unreadRows, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(notifications)
        .where(eq(notifications.userId, userId)),
      this.db
        .select({ total: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false))),
      this.db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);
    const unreadCount = Number(unreadRows[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => this.mapItem(row)),
        unread_count: unreadCount,
        pagination: {
          total,
          limit,
          offset: page,
        },
      },
    };
  }

  async markAsRead(userId: string, id: number) {
    const [updated] = await this.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning();

    if (!updated) {
      throw new NotFoundException(t('NOTIFICATION_NOT_FOUND', { id }));
    }

    return {
      message: 'Success',
      data: this.mapItem(updated),
    };
  }

  async markAllAsRead(userId: string) {
    await this.db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)));

    return {
      message: 'Success',
      data: { unread_count: 0 },
    };
  }

  private mapItem(row: Notification): NotificationItemResponse {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      message: row.message,
      link: row.link,
      is_read: row.isRead,
      created_at: row.createdAt.toISOString(),
    };
  }
}
