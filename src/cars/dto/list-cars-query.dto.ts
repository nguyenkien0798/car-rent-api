import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListCarsQueryDto {
  @ApiPropertyOptional({ default: 9, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ default: 1, minimum: 1, description: '1-based page offset used by frontend' })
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

  @ApiPropertyOptional({ enum: ['recommended', 'popular'] })
  @IsOptional()
  @IsIn(['recommended', 'popular'])
  filter?: 'recommended' | 'popular';

  @ApiPropertyOptional({ example: '1,2', description: 'Comma-separated car type IDs' })
  @IsOptional()
  @IsString()
  type_ids?: string;

  @ApiPropertyOptional({
    example: 'Toyota,Honda',
    description: 'Comma-separated car brand names (case-insensitive)',
  })
  @IsOptional()
  @IsString()
  brands?: string;

  @ApiPropertyOptional({
    example: 'Toyota',
    description: 'Single or comma-separated car brand name (alias of brands)',
  })
  @IsOptional()
  @IsString()
  brand?: string;

  @ApiPropertyOptional({ example: '2,4', description: 'Comma-separated capacities' })
  @IsOptional()
  @IsString()
  capacities?: string;

  @ApiPropertyOptional({ example: '100', description: 'Maximum daily price' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  max_price?: number;

  @ApiPropertyOptional({ example: 'Nissan' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  pickup_location_id?: string;

  @ApiPropertyOptional({ example: '07/12/2026' })
  @IsOptional()
  @IsString()
  pickup_date?: string;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  dropoff_location_id?: string;

  @ApiPropertyOptional({ example: '07/15/2026' })
  @IsOptional()
  @IsString()
  dropoff_date?: string;

  // Legacy query aliases from productService.ts
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  capacity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  price?: string;
}
