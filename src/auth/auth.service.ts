import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { CloudinaryService } from '../common/cloudinary.service.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import {
  passwordResetTokens,
  refreshTokens,
  users,
  type User,
} from '../database/schema/index.js';
import type { LoginDto } from './dto/login.dto.js';
import type { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto.js';
import type { ChangePasswordDto, UpdateProfileDto } from './dto/profile.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { JwtPayload } from './interfaces/jwt-payload.interface.js';
import { buildResetPasswordEmailHtml } from './templates/reset-password.template.js';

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
  private readonly logger = new Logger(AuthService.name);
  private readonly saltRounds = 12;

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly cloudinaryService?: CloudinaryService,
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

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<ApiSuccessResponse<PublicUser>> {
    const updateFields: Partial<typeof users.$inferInsert> = {};
    if (dto.full_name !== undefined) {
      const trimmed = dto.full_name.trim();
      if (trimmed.length < 2) {
        throw new BadRequestException('full_name must be at least 2 characters');
      }
      updateFields.fullName = trimmed;
    }
    if (dto.phone !== undefined) {
      updateFields.phone = dto.phone.trim() || null;
    }
    if (dto.avatar_url !== undefined) {
      updateFields.avatarUrl = dto.avatar_url.trim() || null;
    }

    if (Object.keys(updateFields).length === 0) {
      throw new BadRequestException(
        'At least one field (full_name, phone, or avatar_url) is required',
      );
    }

    const [updated] = await this.db
      .update(users)
      .set(updateFields)
      .where(and(eq(users.id, userId), eq(users.isActive, true)))
      .returning();

    if (!updated) {
      throw new UnauthorizedException('User not found');
    }

    return {
      message: 'Success',
      data: this.toPublicUser(updated),
    };
  }

  async uploadAvatar(
    userId: string,
    file: Express.Multer.File,
  ): Promise<ApiSuccessResponse<PublicUser>> {
    if (!file) {
      throw new BadRequestException('Avatar image file is required');
    }
    if (!this.cloudinaryService) {
      throw new BadRequestException('Storage service is unavailable');
    }

    const [existing] = await this.db
      .select({ id: users.id, avatarUrl: users.avatarUrl, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!existing || !existing.isActive) {
      throw new UnauthorizedException('User not found');
    }

    const stored = await this.cloudinaryService.uploadCarImage(file);

    const [updated] = await this.db
      .update(users)
      .set({ avatarUrl: stored.url })
      .where(eq(users.id, userId))
      .returning();

    if (existing.avatarUrl && existing.avatarUrl !== stored.url) {
      await this.cloudinaryService.deleteImage(existing.avatarUrl).catch(() => undefined);
    }

    return {
      message: 'Success',
      data: this.toPublicUser(updated),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ message: string }> {
    const [user] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found');
    }

    const isCurrentValid = await bcrypt.compare(dto.current_password, user.passwordHash);
    if (!isCurrentValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    if (dto.current_password === dto.new_password) {
      throw new BadRequestException('New password must be different from current password');
    }

    const newHash = await bcrypt.hash(dto.new_password, this.saltRounds);
    const now = new Date();

    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash: newHash }).where(eq(users.id, userId));
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    });

    return { message: 'Password updated successfully' };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{
    message: string;
    data: { email_sent: boolean; reset_token?: string; expires_in_minutes: number };
  }> {
    const email = dto.email.trim().toLowerCase();
    const expiresInMinutes = 15;

    const [user] = await this.db
      .select({ id: users.id, email: users.email, fullName: users.fullName, isActive: users.isActive })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user || !user.isActive) {
      return {
        message: 'If an account with that email exists, a password reset link has been sent.',
        data: { email_sent: false, expires_in_minutes: expiresInMinutes },
      };
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);
    const now = new Date();

    // Invalidate any previous unused reset tokens for this user
    await this.db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));

    await this.db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    const emailSent = await this.sendPasswordResetEmail(user.email, user.fullName, rawToken);

    return {
      message: 'If an account with that email exists, a password reset link has been sent.',
      data: {
        email_sent: emailSent,
        ...(!emailSent ? { reset_token: rawToken } : {}),
        expires_in_minutes: expiresInMinutes,
      },
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = this.hashToken(dto.token.trim());
    const now = new Date();

    const [stored] = await this.db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!stored) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    const newHash = await bcrypt.hash(dto.new_password, this.saltRounds);

    await this.db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash: newHash }).where(eq(users.id, stored.userId));
      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, stored.id));
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(and(eq(refreshTokens.userId, stored.userId), isNull(refreshTokens.revokedAt)));
    });

    return { message: 'Password has been reset successfully' };
  }

  private async sendPasswordResetEmail(
    toEmail: string,
    fullName: string,
    rawToken: string,
  ): Promise<boolean> {
    const resendApiKey = this.configService.get<string>('RESEND_API_KEY')?.trim();
    if (!resendApiKey) {
      this.logger.warn(
        `RESEND_API_KEY not configured; returning reset token in API response for ${toEmail}`,
      );
      return false;
    }

    const mailFrom =
      this.configService.get<string>('MAIL_FROM')?.trim() || 'Morent <onboarding@resend.dev>';
    const frontendUrl = (
      this.configService.get<string>('FRONTEND_URL')?.trim() || 'http://localhost:3000'
    ).replace(/\/+$/, '');
    const resetLink = `${frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: mailFrom,
          to: [toEmail],
          subject: 'Đặt lại mật khẩu tài khoản Morent',
          html: buildResetPasswordEmailHtml({
            fullName,
            resetLink,
            expiresInMinutes: 15,
          }),
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        this.logger.warn(`Failed to send reset email via Resend (${response.status}): ${body}`);
        return false;
      }
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Error sending reset email via Resend: ${message}`);
      return false;
    }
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
