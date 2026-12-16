import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Loyalty')
@ApiBearerAuth()
@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user loyalty points, tier, and point history' })
  getMyLoyalty(@CurrentUser() user: AuthenticatedUser) {
    return this.ordersService.getLoyaltyProfile(user.id);
  }
}
