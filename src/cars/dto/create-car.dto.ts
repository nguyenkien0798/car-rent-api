import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CarImageItemDto {
  @ApiProperty({ example: '/uploads/cars/car-interior.jpg' })
  @IsString()
  @IsNotEmpty()
  image_url: string;

  @ApiPropertyOptional({ example: 'Spacious & Modern Interior' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ example: 'Clean, well-maintained cabin ready for every journey.' })
  @IsOptional()
  @IsString()
  content?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort_order?: number;
}

export class CreateCarDto {
  @ApiProperty({ example: 'Mercedes-Benz C300', maxLength: 150 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @ApiPropertyOptional({ example: 'Mercedes-Benz', maxLength: 100, default: 'Other' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  brand?: string;

  @ApiProperty({ example: 'Luxury executive sedan with refined cabin and smooth turbo performance.' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiProperty({
    example: '/uploads/cars/mercedes-c300.jpg',
    description: 'Relative /uploads/cars/... path from upload API or full https:// image URL',
  })
  @IsString()
  @IsNotEmpty()
  thumbnail_url: string;

  @ApiProperty({ example: 'Automatic', description: 'Manual or Automatic', maxLength: 50 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  steering: string;

  @ApiProperty({ example: 70, description: 'Fuel tank capacity in liters' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  gasoline: number;

  @ApiProperty({ example: 4, description: 'Number of seats (e.g. 2, 4, 6, 8)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacity: number;

  @ApiProperty({ example: 110, description: 'Base daily rental price (USD)' })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  price: number;

  @ApiPropertyOptional({ example: 95, description: 'Discounted daily price (0 = no discount)', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  sale_price?: number;

  @ApiProperty({ example: 4, description: 'ID from GET /api/v1/car-tags -> data.types' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  car_type_id: number;

  @ApiProperty({ example: 1, description: 'ID from GET /api/v1/locations (1 = Da Nang, 2 = Quang Nam)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  location_id: number;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  is_popular?: boolean;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  is_recommended?: boolean;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  is_available?: boolean;

  @ApiPropertyOptional({
    type: [CarImageItemDto],
    description: 'Optional gallery images for car detail page',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CarImageItemDto)
  images?: CarImageItemDto[];
}
