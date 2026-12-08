import { Module } from '@nestjs/common';
import { CloudinaryService } from '../common/cloudinary.service.js';
import { CarsController } from './cars.controller.js';
import { CarsService } from './cars.service.js';

@Module({
  controllers: [CarsController],
  providers: [CarsService, CloudinaryService],
  exports: [CarsService, CloudinaryService],
})
export class CarsModule {}
