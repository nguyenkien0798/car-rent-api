import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';

export class CarAvailabilityQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-16',
    description: 'Start date in YYYY-MM-DD format (default: today)',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be in YYYY-MM-DD format' })
  from?: string;

  @ApiPropertyOptional({
    example: '2027-03-16',
    description: 'End date in YYYY-MM-DD format (default: today + 90 days)',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be in YYYY-MM-DD format' })
  to?: string;
}
