import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Add-ons')
@Controller('addons')
export class AddonsController {
  constructor(private readonly ordersService: OrdersService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List active rental add-ons and insurance options' })
  findAll() {
    return this.ordersService.listAddons();
  }
}
