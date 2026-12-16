import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Nguyen Van A', minLength: 2, maxLength: 150 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  full_name?: string;

  @ApiPropertyOptional({ example: '0901234567', maxLength: 20 })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/demo/image/upload/avatar.png' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatar_url?: string;
}

export class ChangePasswordDto {
  @ApiProperty({ example: 'OldPass@123', minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(100)
  current_password: string;

  @ApiProperty({ example: 'NewPass@456', minLength: 6 })
  @IsString()
  @MinLength(6)
  @MaxLength(100)
  new_password: string;
}

export class SubmitKycDto {
  @ApiProperty({ example: '079201012345', minLength: 5, maxLength: 64 })
  @IsString()
  @MinLength(5)
  @MaxLength(64)
  license_number: string;
}
