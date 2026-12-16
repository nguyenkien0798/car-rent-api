import { Module } from '@nestjs/common';
import { StorageModule } from '../common/storage.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SosController } from './sos.controller.js';
import { SosService } from './sos.service.js';

@Module({
  imports: [StorageModule, NotificationsModule],
  controllers: [SosController],
  providers: [SosService],
  exports: [SosService],
})
export class SosModule {}
