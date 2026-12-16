import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'nguyen.van.a@example.com' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'Secret@123' })
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  password: string;
}

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google OAuth ID token (credential)' })
  @IsString()
  @MinLength(10)
  id_token: string;
}
