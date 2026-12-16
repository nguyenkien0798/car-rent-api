import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { AdminService } from './admin.service.js';
import {
  AdminListCouponsQueryDto,
  AdminListKycQueryDto,
  AdminListOrdersQueryDto,
  AdminListReviewsQueryDto,
  AdminListUsersQueryDto,
  AdminReviewKycDto,
  AdminStatsQueryDto,
  AdminUpdateUserDto,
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

  @Get('users')
  @ApiOperation({ summary: 'List users with filters and pagination (admin only)' })
  listUsers(@Query() query: AdminListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user role or active status (admin only)' })
  updateUser(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.adminService.updateUser(admin, id, dto);
  }

  @Get('reviews')
  @ApiOperation({ summary: 'List all car reviews with filters (admin only)' })
  listReviews(@Query() query: AdminListReviewsQueryDto) {
    return this.adminService.listReviews(query);
  }

  @Delete('reviews/:id')
  @ApiOperation({ summary: 'Delete a review and recalculate car avg_rating (admin only)' })
  deleteReview(@Param('id', ParseIntPipe) id: number) {
    return this.adminService.deleteReview(id);
  }

  @Get('kyc')
  @ApiOperation({ summary: 'List user KYC verification submissions (admin only)' })
  listKyc(@Query() query: AdminListKycQueryDto) {
    return this.adminService.listKyc(query);
  }

  @Patch('kyc/:userId')
  @ApiOperation({ summary: 'Approve or reject user KYC submission (admin only)' })
  reviewKyc(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AdminReviewKycDto,
  ) {
    return this.adminService.reviewKyc(userId, dto);
  }
}
