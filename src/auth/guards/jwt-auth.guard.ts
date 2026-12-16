import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { t } from '../../common/i18n/messages.js';
import { DRIZZLE_DB, type DrizzleDB } from '../../database/database.module.js';
import { users } from '../../database/schema/index.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { AuthenticatedUser, JwtPayload } from '../interfaces/jwt-payload.interface.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const token = this.extractTokenFromHeader(request);

    if (isPublic) {
      if (token) {
        try {
          const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
          const payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
          const [dbUser] = await this.db
            .select({ id: users.id, email: users.email, role: users.role, isActive: users.isActive })
            .from(users)
            .where(eq(users.id, payload.sub))
            .limit(1);
          if (dbUser && dbUser.isActive) {
            request.user = {
              id: dbUser.id,
              email: dbUser.email,
              role: dbUser.role,
            };
          }
        } catch {
          // Ignore invalid/expired token on public routes
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'AUTH-0504',
        message: t('AUTH_MISSING_TOKEN'),
      });
    }

    try {
      const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
      const [dbUser] = await this.db
        .select({ id: users.id, email: users.email, role: users.role, isActive: users.isActive })
        .from(users)
        .where(eq(users.id, payload.sub))
        .limit(1);

      if (!dbUser || !dbUser.isActive) {
        throw new UnauthorizedException({
          statusCode: 401,
          error_id: 'AUTH-0504',
          message: t('AUTH_ACCOUNT_UNAVAILABLE'),
        });
      }

      request.user = {
        id: dbUser.id,
        email: dbUser.email,
        role: dbUser.role,
      };
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'AUTH-0504',
        message: t('AUTH_INVALID_TOKEN'),
      });
    }
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const authorization = request.headers.authorization;
    if (!authorization) {
      return undefined;
    }
    const [type, token] = authorization.split(' ');
    return type === 'Bearer' ? token : undefined;
  }
}
