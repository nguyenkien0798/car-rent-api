import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { PaypalService } from './paypal.service.js';

@Module({
  controllers: [OrdersController],
  providers: [OrdersService, PaypalService],
  exports: [OrdersService, PaypalService],
})
export class OrdersModule {}
