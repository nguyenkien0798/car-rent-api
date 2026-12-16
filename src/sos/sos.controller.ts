import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { t } from '../common/i18n/messages.js';
import {
  AdminListSosQueryDto,
  AdminUpdateSosStatusDto,
  CreateSosDto,
  SOS_ISSUE_TYPES,
} from './dto/sos.dto.js';
import { SosService } from './sos.service.js';

const ALLOWED_SOS_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const sosMulterOptions = {
  storage: memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
  fileFilter: (
    _req: unknown,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!ALLOWED_SOS_IMAGE_MIMES.has(file.mimetype)) {
      cb(new BadRequestException(t('SOS_IMAGE_INVALID_TYPE')), false);
      return;
    }
    cb(null, true);
  },
};

@ApiTags('SOS Roadside Assistance')
@ApiBearerAuth()
@Controller()
export class SosController {
  constructor(private readonly sosService: SosService) {}

  @Post('orders/:id/sos')
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({ summary: 'Submit a 24/7 emergency roadside assistance (SOS) request for a paid order' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        issue_type: { type: 'string', enum: SOS_ISSUE_TYPES },
        description: { type: 'string' },
        latitude: { type: 'number' },
        longitude: { type: 'number' },
        address: { type: 'string' },
        phone_number: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
      required: ['issue_type'],
    },
  })
  @UseInterceptors(FileInterceptor('file', sosMulterOptions))
  createSos(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateSosDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.sosService.createSos(user.id, id, dto, file);
  }

  @Get('orders/:id/sos')
  @ApiOperation({ summary: 'List SOS requests for an order (owner or admin)' })
  listOrderSos(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.sosService.listOrderSos(user, id);
  }

  @Roles('admin')
  @Get('admin/sos')
  @ApiOperation({ summary: 'List all SOS requests for admin dispatch center (admin only)' })
  adminListSos(@Query() query: AdminListSosQueryDto) {
    return this.sosService.adminListSos(query);
  }

  @Roles('admin')
  @Patch('admin/sos/:sosId/status')
  @ApiOperation({ summary: 'Update SOS request dispatch status and notify customer (admin only)' })
  adminUpdateSosStatus(
    @Param('sosId', ParseIntPipe) sosId: number,
    @Body() dto: AdminUpdateSosStatusDto,
  ) {
    return this.sosService.adminUpdateSosStatus(sosId, dto);
  }
}
