import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import type { DrizzleDB } from '../database/database.module.js';

function createConfigServiceMock(): ConfigService {
  const values: Record<string, string> = {
    JWT_ACCESS_SECRET: 'test-access-secret-32-chars-minimum',
    JWT_REFRESH_SECRET: 'test-refresh-secret-32-chars-minimum',
    JWT_ACCESS_EXPIRES_IN: '15m',
    JWT_REFRESH_EXPIRES_IN: '7d',
  };

  return {
    get: vi.fn((key: string, defaultValue?: string) => values[key] ?? defaultValue),
    getOrThrow: vi.fn((key: string) => {
      const value = values[key];
      if (!value) throw new Error(`Missing config ${key}`);
      return value;
    }),
  } as unknown as ConfigService;
}

describe('AuthService', () => {
  it('registers a new user with full_name and returns envelope without passwordHash', async () => {
    const createdUser = {
      id: 'user-uuid-1',
      email: 'alice@example.com',
      passwordHash: 'hashed-password',
      fullName: 'Alice Nguyen',
      phone: '0901234567',
      avatarUrl: null,
      role: 'user' as const,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
      insert: vi
        .fn()
        .mockReturnValueOnce({
          values: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([createdUser]),
          }),
        })
        .mockReturnValueOnce({
          values: vi.fn().mockResolvedValue(undefined),
        }),
    } as unknown as DrizzleDB;

    const jwtService = new JwtService();
    const service = new AuthService(dbMock, jwtService, createConfigServiceMock());

    const result = await service.register({
      email: 'Alice@Example.com',
      password: 'Password@123',
      full_name: 'Alice Nguyen',
      phone: '0901234567',
    });

    expect(result.message).toBe('Success');
    expect(result.data.user.email).toBe('alice@example.com');
    expect(result.data.user.full_name).toBe('Alice Nguyen');
    expect('passwordHash' in result.data.user).toBe(false);
    expect(result.data.access_token).toBeTruthy();
    expect(result.data.refresh_token).toBeTruthy();
  });

  it('throws ConflictException when registering an existing email', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 'existing-id' }]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());

    await expect(
      service.register({
        email: 'alice@example.com',
        password: 'Password@123',
        full_name: 'Alice Nguyen',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('logs in a valid user and returns tokens in frontend envelope', async () => {
    const passwordHash = await bcrypt.hash('Password@123', 4);
    const existingUser = {
      id: 'user-uuid-1',
      email: 'alice@example.com',
      passwordHash,
      fullName: 'Alice Nguyen',
      phone: null,
      avatarUrl: null,
      role: 'user' as const,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([existingUser]),
          }),
        }),
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockResolvedValue(undefined),
      }),
    } as unknown as DrizzleDB;

    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());

    const result = await service.login({
      email: 'alice@example.com',
      password: 'Password@123',
    });

    expect(result.message).toBe('Success');
    expect(result.data.user.id).toBe('user-uuid-1');
    expect('passwordHash' in result.data.user).toBe(false);
    expect(result.data.access_token).toBeTruthy();
    expect(result.data.refresh_token).toBeTruthy();
  });

  it('throws UnauthorizedException when password is invalid', async () => {
    const passwordHash = await bcrypt.hash('Password@123', 4);
    const existingUser = {
      id: 'user-uuid-1',
      email: 'alice@example.com',
      passwordHash,
      fullName: 'Alice Nguyen',
      phone: null,
      avatarUrl: null,
      role: 'user' as const,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([existingUser]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());

    await expect(
      service.login({
        email: 'alice@example.com',
        password: 'WrongPassword',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns errors.jwt expired when verifyEmail receives an invalid token', async () => {
    const dbMock = {} as unknown as DrizzleDB;
    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());

    const result = await service.verifyEmail('invalid-token');
    expect(result).toBe('errors.jwt expired');
  });

  it('updates user profile fields', async () => {
    const now = new Date();
    const dbMock = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([
              {
                id: 'user-uuid-1',
                email: 'alice@example.com',
                passwordHash: 'hash',
                fullName: 'Alice Updated',
                phone: '0909999999',
                avatarUrl: null,
                role: 'user' as const,
                isActive: true,
                createdAt: now,
                updatedAt: now,
              },
            ]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());
    const result = await service.updateProfile('user-uuid-1', {
      full_name: 'Alice Updated',
      phone: '0909999999',
    });

    expect(result.data.full_name).toBe('Alice Updated');
    expect(result.data.phone).toBe('0909999999');
  });

  it('generates a password reset token when forgotPassword is called without Resend key', async () => {
    const insertValues = vi.fn().mockResolvedValue(undefined);
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([
              { id: 'user-uuid-1', email: 'alice@example.com', fullName: 'Alice', isActive: true },
            ]),
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert: vi.fn().mockReturnValue({ values: insertValues }),
    } as unknown as DrizzleDB;

    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());
    const result = await service.forgotPassword({ email: 'alice@example.com' });

    expect(result.data.email_sent).toBe(false);
    expect(result.data.reset_token).toBeTruthy();
    expect(insertValues).toHaveBeenCalledTimes(1);
  });

  it('rejects resetPassword when token is invalid or expired', async () => {
    const dbMock = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as unknown as DrizzleDB;

    const service = new AuthService(dbMock, new JwtService(), createConfigServiceMock());
    await expect(
      service.resetPassword({ token: 'bad-token', new_password: 'NewPassword@123' }),
    ).rejects.toThrow('Invalid or expired password reset token');
  });

  it('rejects googleLogin with 503 when GOOGLE_CLIENT_ID is not configured', async () => {
    const service = new AuthService({} as unknown as DrizzleDB, new JwtService(), createConfigServiceMock());
    await expect(
      service.googleLogin({ id_token: 'fake-google-id-token-12345' }),
    ).rejects.toThrow('Google Sign-In is not configured on the server.');
  });
});
