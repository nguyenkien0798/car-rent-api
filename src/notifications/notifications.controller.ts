import {
  Controller,
  Get,
  Headers,
  type MessageEvent,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Observable } from 'rxjs';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import type { AuthenticatedUser, JwtPayload } from '../auth/interfaces/jwt-payload.interface.js';
import { t } from '../common/i18n/messages.js';
import { ListNotificationsQueryDto } from './dto/list-notifications-query.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Sse('stream')
  @ApiOperation({
    summary: 'Real-time Server-Sent Events (SSE) stream for user notifications',
  })
  @ApiQuery({
    name: 'token',
    required: false,
    description: 'JWT access token (for browser EventSource that cannot set Authorization header)',
  })
  async stream(
    @Headers('authorization') authorization?: string,
    @Query('token') queryToken?: string,
  ): Promise<Observable<MessageEvent>> {
    const bearerToken =
      authorization && authorization.startsWith('Bearer ')
        ? authorization.slice(7).trim()
        : undefined;
    const token = bearerToken || queryToken?.trim();

    if (!token) {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'AUTH-0504',
        message: t('AUTH_MISSING_TOKEN'),
      });
    }

    let payload: JwtPayload;
    try {
      const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException({
        statusCode: 401,
        error_id: 'AUTH-0504',
        message: t('AUTH_INVALID_TOKEN'),
      });
    }

    await this.notificationsService.assertUserActive(payload.sub);
    return this.notificationsService.streamForUser(payload.sub);
  }

  @Get()
  @ApiOperation({ summary: 'List notifications for the authenticated user' })
  findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: ListNotificationsQueryDto) {
    return this.notificationsService.findAllByUser(user.id, query);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read for the authenticated user' })
  markAllAsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notificationsService.markAllAsRead(user.id);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a single notification as read' })
  markAsRead(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.markAsRead(user.id, id);
  }
}
