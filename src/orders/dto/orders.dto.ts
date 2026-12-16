import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PreviewOrderItemDto {
  @ApiProperty({ example: '1' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id: number;

  @ApiPropertyOptional({ example: 'MORENT10' })
  @IsOptional()
  @IsString()
  coupon_code?: string;

  @ApiPropertyOptional({ example: '07/12/2026' })
  @IsOptional()
  @IsString()
  pickup_date?: string;

  @ApiPropertyOptional({ example: '07/14/2026' })
  @IsOptional()
  @IsString()
  dropoff_date?: string;
}

export class PreviewOrderDto {
  @ApiProperty({ type: [PreviewOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PreviewOrderItemDto)
  items: PreviewOrderItemDto[];

  @ApiPropertyOptional({ example: 'MORENT10' })
  @IsOptional()
  @IsString()
  coupon_code?: string;

  @ApiPropertyOptional({
    type: [Number],
    example: [1, 2],
    description: 'Optional IDs of rental add-ons from GET /api/v1/addons',
  })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  addon_ids?: number[];

  @ApiPropertyOptional({
    example: 500,
    minimum: 0,
    description: 'Optional loyalty points to redeem (100 points = $1, max 30% of order)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  use_points?: number;
}

export class CreateOrderItemDto {
  @ApiProperty({ example: '1' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({ example: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  sale_price?: number;

  @ApiProperty({ example: '1' })
  @Type(() => String)
  @IsString()
  @IsNotEmpty()
  pickup_location_id: string;

  @ApiProperty({ example: '07/12/2026' })
  @IsString()
  @IsNotEmpty()
  pickup_date: string;

  @ApiProperty({ example: '1' })
  @Type(() => String)
  @IsString()
  @IsNotEmpty()
  dropoff_location_id: string;

  @ApiProperty({ example: '07/14/2026' })
  @IsString()
  @IsNotEmpty()
  dropoff_date: string;
}

export class CreateOrderDto {
  @ApiProperty({ example: 'Nguyen Van A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  customer_name: string;

  @ApiProperty({ example: '0901234567' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone_number: string;

  @ApiProperty({ example: '123 Le Loi' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  address: string;

  @ApiProperty({ example: 'Da Nang' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  city: string;

  @ApiPropertyOptional({ example: 'MORENT10' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  coupon_code?: string;

  @ApiProperty({ example: 2, description: '1 = PayPal, 2 = COD, 3 = VietQR' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3)
  payment_method_id: number;

  @ApiPropertyOptional({
    type: [Number],
    example: [1, 2],
    description: 'Optional IDs of rental add-ons from GET /api/v1/addons',
  })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  addon_ids?: number[];

  @ApiPropertyOptional({
    example: 500,
    minimum: 0,
    description: 'Optional loyalty points to redeem (100 points = $1, max 30% of order)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  use_points?: number;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];
}

export class ListOrdersQueryDto {
  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  offset?: number;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export class PaymentActionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  orderID?: string;
}

export class ExtendOrderDto {
  @ApiProperty({ example: '2026-12-24', description: 'New drop-off date in YYYY-MM-DD format' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'new_dropoff_date must be in YYYY-MM-DD format' })
  new_dropoff_date: string;
}

export class ListOrderMessagesQueryDto {
  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class SendOrderMessageDto {
  @ApiProperty({ example: 'Xin chào, tôi muốn hỏi điểm nhận xe tại sân bay.', maxLength: 1000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  content: string;
}
