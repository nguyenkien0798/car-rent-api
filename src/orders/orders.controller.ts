import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import {
  CreateOrderDto,
  ListOrdersQueryDto,
  PaymentActionDto,
  PreviewOrderDto,
} from './dto/orders.dto.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview rental order pricing and validate coupon' })
  preview(@Body() dto: PreviewOrderDto) {
    return this.ordersService.preview(dto);
  }

  @Post('payments/:orderID/capture')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Capture payment for an order' })
  capturePayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderID') orderID: string,
    @Body() _dto?: PaymentActionDto,
  ) {
    return this.ordersService.capturePayment(user.id, orderID);
  }

  @Put('payments/:orderID/cancel')
  @ApiOperation({ summary: 'Cancel payment for an order' })
  cancelPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orderID') orderID: string,
    @Body() _dto?: PaymentActionDto,
  ) {
    return this.ordersService.cancelPayment(user.id, orderID);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new rental order' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOrderDto) {
    return this.ordersService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List orders of the authenticated user' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: ListOrdersQueryDto) {
    return this.ordersService.findAllByUser(user.id, query);
  }

  @Get(':id/vietqr')
  @ApiOperation({ summary: 'Get VietQR bank transfer payment details for an order' })
  getVietQr(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.ordersService.getVietQrForOrder(user, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order details by ID' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.ordersService.findOneByUser(user.id, id);
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel an open or pending order by ID' })
  cancelOrder(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.ordersService.cancelOrder(user.id, id);
  }
}
