import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import { refreshTokens, users, type User } from '../database/schema/index.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { JwtPayload } from './interfaces/jwt-payload.interface.js';

export interface PublicUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: User['role'];
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface AuthResponseData {
  user: PublicUser;
  access_token: string;
  refresh_token: string;
}

export interface ApiSuccessResponse<T> {
  message: string;
  data: T;
}

@Injectable()
export class AuthService {
  private readonly saltRounds = 12;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<ApiSuccessResponse<AuthResponseData>> {
    const fullName = (dto.full_name ?? dto.fullName ?? '').trim();
    if (fullName.length < 2) {
      throw new BadRequestException('full_name is required and must be at least 2 characters');
    }

    const email = dto.email.trim().toLowerCase();

    const [existing] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);

    const [createdUser] = await this.db
      .insert(users)
      .values({
        email,
        passwordHash,
        fullName,
        phone: dto.phone?.trim() || null,
      })
      .returning();

    const tokens = await this.issueTokenPair(createdUser);

    return {
      message: 'Success',
      data: {
        user: this.toPublicUser(createdUser),
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      },
    };
  }

  async login(dto: LoginDto): Promise<ApiSuccessResponse<AuthResponseData>> {
    const email = dto.email.trim().toLowerCase();

    const [user] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokenPair(user);

    return {
      message: 'Success',
      data: {
        user: this.toPublicUser(user),
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      },
    };
  }

  async verifyEmail(token?: string): Promise<{ message: string } | string> {
    if (!token) {
      return 'errors.jwt expired';
    }

    try {
      const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
      await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
      return { message: 'Success' };
    } catch {
      return 'errors.jwt expired';
    }
  }

  async refresh(refreshToken?: string): Promise<ApiSuccessResponse<AuthResponseData>> {
    if (!refreshToken) {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'CUS-0406',
        message: 'Missing refresh token',
      });
    }

    const refreshSecret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret: refreshSecret,
      });
    } catch {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'CUS-0406',
        message: 'Invalid or expired refresh token',
      });
    }

    const tokenHash = this.hashToken(refreshToken);
    const now = new Date();

    const [storedToken] = await this.db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.userId, payload.sub),
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!storedToken) {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'CUS-0406',
        message: 'Refresh token has been revoked or expired',
      });
    }

    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!user || !user.isActive) {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'CUS-0406',
        message: 'User account is unavailable',
      });
    }

    await this.db
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(eq(refreshTokens.id, storedToken.id));

    const tokens = await this.issueTokenPair(user);

    return {
      message: 'Success',
      data: {
        user: this.toPublicUser(user),
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
      },
    };
  }

  async logout(userId: string, refreshToken?: string): Promise<{ message: string }> {
    const now = new Date();

    if (refreshToken) {
      const tokenHash = this.hashToken(refreshToken);
      await this.db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.userId, userId),
            eq(refreshTokens.tokenHash, tokenHash),
            isNull(refreshTokens.revokedAt),
          ),
        );
    } else {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    }

    return { message: 'Success' };
  }

  async getProfile(userId: string): Promise<ApiSuccessResponse<PublicUser>> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found');
    }

    return {
      message: 'Success',
      data: this.toPublicUser(user),
    };
  }

  private async issueTokenPair(
    user: User,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    const accessSecret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    const accessExpiresIn = this.parseDurationToSeconds(
      this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
    );
    const refreshExpiresIn = this.parseDurationToSeconds(
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: accessExpiresIn,
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: refreshExpiresIn,
      }),
    ]);

    await this.db.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + refreshExpiresIn * 1000),
    });

    return { accessToken, refreshToken };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      full_name: user.fullName,
      phone: user.phone,
      avatar_url: user.avatarUrl,
      role: user.role,
      is_active: user.isActive,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
    };
  }

  private parseDurationToSeconds(raw: string): number {
    const trimmed = raw.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.floor(numeric);
    }

    const match = /^(\d+)([smhd])$/i.exec(trimmed);
    if (!match) {
      return 900;
    }

    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    const multipliers: Record<string, number> = {
      s: 1,
      m: 60,
      h: 3600,
      d: 86400,
    };

    return amount * (multipliers[unit] ?? 60);
  }
}
