import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, inArray, or } from 'drizzle-orm';
import { formatIsoDate, parseRentalDate } from '../common/date-range.util.js';
import { t } from '../common/i18n/messages.js';
import { runWithLang } from '../common/i18n/request-lang.context.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import { orderItems, orders } from '../database/schema/index.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class RentalReminderService {
  private readonly logger = new Logger(RentalReminderService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly notificationsService: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async sendUpcomingRentalReminders(): Promise<{ pickupSent: number; dropoffSent: number }> {
    const now = new Date();
    const nowMs = now.getTime();
    const pickupWindowMs = 24 * 60 * 60 * 1000;
    const dropoffWindowMs = 3 * 60 * 60 * 1000;

    const candidateOrders = await this.db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.status, 'paid'),
          or(eq(orders.pickupReminded, false), eq(orders.dropoffReminded, false)),
        ),
      );

    if (candidateOrders.length === 0) {
      return { pickupSent: 0, dropoffSent: 0 };
    }

    const orderIds = candidateOrders.map((o) => o.id);
    const items = await this.db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));

    const firstItemByOrderId = new Map<number, (typeof items)[number]>();
    for (const item of items) {
      if (!firstItemByOrderId.has(item.orderId)) {
        firstItemByOrderId.set(item.orderId, item);
      }
    }

    let pickupSent = 0;
    let dropoffSent = 0;

    for (const order of candidateOrders) {
      const item = firstItemByOrderId.get(order.id);
      if (!item) {
        continue;
      }

      const pickupDate = parseRentalDate(item.pickupDate);
      const dropoffDate = parseRentalDate(item.dropoffDate);

      if (!order.pickupReminded && pickupDate) {
        const diffMs = pickupDate.getTime() - nowMs;
        if (diffMs > 0 && diffMs <= pickupWindowMs) {
          await this.db
            .update(orders)
            .set({ pickupReminded: true })
            .where(eq(orders.id, order.id));

          await runWithLang('vi', () =>
            this.notificationsService.create({
              userId: order.userId,
              type: 'rental_reminder',
              title: t('NOTIF_PICKUP_REMINDER_TITLE', { code: order.code }),
              message: t('NOTIF_PICKUP_REMINDER_BODY', {
                code: order.code,
                car: item.carName,
                date: formatIsoDate(pickupDate),
              }),
              link: `/orders/${order.id}`,
            }),
          ).catch((err) => {
            this.logger.warn(`Failed pickup reminder for order ${order.id}: ${String(err)}`);
          });
          pickupSent += 1;
        }
      }

      if (!order.dropoffReminded && dropoffDate) {
        // Treat drop-off deadline as end of drop-off day (18:00 UTC / evening) if date-only
        const dropoffDeadlineMs = dropoffDate.getTime() + 18 * 60 * 60 * 1000;
        const diffMs = dropoffDeadlineMs - nowMs;
        if (diffMs > 0 && diffMs <= dropoffWindowMs) {
          await this.db
            .update(orders)
            .set({ dropoffReminded: true })
            .where(eq(orders.id, order.id));

          await runWithLang('vi', () =>
            this.notificationsService.create({
              userId: order.userId,
              type: 'rental_reminder',
              title: t('NOTIF_DROPOFF_REMINDER_TITLE', { code: order.code }),
              message: t('NOTIF_DROPOFF_REMINDER_BODY', {
                code: order.code,
                car: item.carName,
                date: formatIsoDate(dropoffDate),
              }),
              link: `/orders/${order.id}`,
            }),
          ).catch((err) => {
            this.logger.warn(`Failed dropoff reminder for order ${order.id}: ${String(err)}`);
          });
          dropoffSent += 1;
        }
      }
    }

    if (pickupSent > 0 || dropoffSent > 0) {
      this.logger.log(
        `Sent rental reminders (pickup: ${pickupSent}, dropoff: ${dropoffSent})`,
      );
    }

    return { pickupSent, dropoffSent };
  }
}
