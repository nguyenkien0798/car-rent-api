import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AdminService } from './admin.service.js';
import {
  AdminListCouponsQueryDto,
  AdminListOrdersQueryDto,
  AdminStatsQueryDto,
  CreateCouponDto,
  UpdateCouponDto,
  UpdateOrderStatusDto,
} from './dto/admin.dto.js';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('orders')
  @ApiOperation({ summary: 'List all rental orders (admin only)' })
  listOrders(@Query() query: AdminListOrdersQueryDto) {
    return this.adminService.listOrders(query);
  }

  @Patch('orders/:id/status')
  @ApiOperation({ summary: 'Update order status and notify customer (admin only)' })
  updateOrderStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.adminService.updateOrderStatus(id, dto);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get dashboard analytics and revenue stats (admin only)' })
  getStats(@Query() query: AdminStatsQueryDto) {
    return this.adminService.getStats(query);
  }

  @Get('coupons')
  @ApiOperation({ summary: 'List coupons with pagination and filters (admin only)' })
  listCoupons(@Query() query: AdminListCouponsQueryDto) {
    return this.adminService.listCoupons(query);
  }

  @Post('coupons')
  @ApiOperation({ summary: 'Create a new coupon (admin only)' })
  createCoupon(@Body() dto: CreateCouponDto) {
    return this.adminService.createCoupon(dto);
  }

  @Patch('coupons/:id')
  @ApiOperation({ summary: 'Update a coupon (admin only)' })
  updateCoupon(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCouponDto) {
    return this.adminService.updateCoupon(id, dto);
  }

  @Delete('coupons/:id')
  @ApiOperation({ summary: 'Delete a coupon (admin only)' })
  deleteCoupon(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteCoupon(id);
  }
}
