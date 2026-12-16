import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { SosIssueType, SosStatus } from '../../database/schema/index.js';

export const SOS_ISSUE_TYPES: SosIssueType[] = [
  'flat_tire',
  'dead_battery',
  'accident',
  'engine_failure',
  'out_of_fuel',
  'other',
];

export const SOS_STATUSES: SosStatus[] = ['open', 'dispatched', 'resolved'];

const optionalNumberTransform = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const num = Number(value);
  return Number.isNaN(num) ? value : num;
};

export class CreateSosDto {
  @ApiProperty({ enum: SOS_ISSUE_TYPES, example: 'flat_tire' })
  @IsIn(SOS_ISSUE_TYPES)
  issue_type: SosIssueType;

  @ApiPropertyOptional({
    example: 'Xe bị thủng lốp sau bên phải trên đường Võ Nguyên Giáp.',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: 16.0544 })
  @IsOptional()
  @Transform(optionalNumberTransform)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 108.2428 })
  @IsOptional()
  @Transform(optionalNumberTransform)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: 'Gần biển Mỹ Khê, Đà Nẵng', maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional({ example: '0901234567', maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone_number?: string;
}

export class AdminListSosQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: SOS_STATUSES })
  @IsOptional()
  @IsIn(SOS_STATUSES)
  status?: SosStatus;
}

export class AdminUpdateSosStatusDto {
  @ApiProperty({ enum: SOS_STATUSES, example: 'dispatched' })
  @IsIn(SOS_STATUSES)
  status: SosStatus;

  @ApiPropertyOptional({
    example: 'Đội cứu hộ số 2 (SĐT: 0905111222) đang di chuyển tới, dự kiến 15 phút.',
    maxLength: 1000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  admin_note?: string;
}
