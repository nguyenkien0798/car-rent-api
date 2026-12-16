import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AddonsController } from './addons.controller.js';
import { LoyaltyController } from './loyalty.controller.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { PaypalService } from './paypal.service.js';
import { RentalReminderService } from './rental-reminder.service.js';

@Module({
  imports: [NotificationsModule],
  controllers: [OrdersController, AddonsController, LoyaltyController],
  providers: [OrdersService, PaypalService, RentalReminderService],
  exports: [OrdersService, PaypalService],
})
export class OrdersModule {}
