import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  type MessageEvent,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, count, desc, eq } from 'drizzle-orm';
import { finalize, interval, map, merge, of, Subject, type Observable } from 'rxjs';
import { t } from '../common/i18n/messages.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import { notifications, users, type Notification } from '../database/schema/index.js';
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
export class NotificationsService implements BeforeApplicationShutdown {
  private readonly streams = new Map<string, Set<Subject<MessageEvent>>>();

  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  beforeApplicationShutdown(): void {
    for (const userStreams of this.streams.values()) {
      for (const stream of userStreams) {
        stream.complete();
      }
    }
    this.streams.clear();
  }

  async assertUserActive(userId: string): Promise<void> {
    const [user] = await this.db
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || !user.isActive) {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'AUTH-0504',
        message: t('AUTH_ACCOUNT_UNAVAILABLE'),
      });
    }
  }

  streamForUser(userId: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    let userStreams = this.streams.get(userId);
    if (!userStreams) {
      userStreams = new Set();
      this.streams.set(userId, userStreams);
    }
    userStreams.add(subject);

    const initial$ = of<MessageEvent>({
      type: 'connected',
      data: { timestamp: new Date().toISOString() },
    });

    const heartbeat$ = interval(25_000).pipe(
      map(
        (): MessageEvent => ({
          type: 'heartbeat',
          data: { timestamp: new Date().toISOString() },
        }),
      ),
    );

    return merge(initial$, subject.asObservable(), heartbeat$).pipe(
      finalize(() => {
        const set = this.streams.get(userId);
        if (set) {
          set.delete(subject);
          if (set.size === 0) {
            this.streams.delete(userId);
          }
        }
        subject.complete();
      }),
    );
  }

  emitEventToUsers(userIds: string[], type: string, data: string | object): void {
    const uniqueIds = new Set(userIds);
    for (const userId of uniqueIds) {
      const listeners = this.streams.get(userId);
      if (!listeners || listeners.size === 0) {
        continue;
      }
      for (const stream of listeners) {
        stream.next({ type, data });
      }
    }
  }

  async create(input: CreateNotificationInput): Promise<void> {
    const insertedRows = await this.db
      .insert(notifications)
      .values({
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
      })
      .returning();

    const created = insertedRows?.[0];
    const listeners = this.streams.get(input.userId);
    if (created && listeners && listeners.size > 0) {
      const [unreadRow] = await this.db
        .select({ total: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, input.userId), eq(notifications.isRead, false)));

      const payload = {
        notification: this.mapItem(created),
        unread_count: Number(unreadRow?.total ?? 1),
      };

      for (const stream of listeners) {
        stream.next({
          type: 'notification',
          data: payload,
        });
      }
    }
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
