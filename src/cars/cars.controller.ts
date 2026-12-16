import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { t } from '../common/i18n/messages.js';
import { CarsService } from './cars.service.js';
import { CarAvailabilityQueryDto } from './dto/car-availability-query.dto.js';
import { CreateCarDto } from './dto/create-car.dto.js';
import { ListCarsQueryDto } from './dto/list-cars-query.dto.js';
import { ListFavoritesQueryDto } from './dto/list-favorites-query.dto.js';
import { UpdateCarDto } from './dto/update-car.dto.js';
import { UploadCarImageDto } from './dto/upload-car-image.dto.js';

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/svg+xml',
]);

const carImageMulterOptions = {
  storage: memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
  fileFilter: (
    _req: unknown,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new BadRequestException(t('CAR_IMAGE_INVALID_TYPE')), false);
      return;
    }
    cb(null, true);
  },
};

@ApiTags('Cars')
@Controller()
export class CarsController {
  constructor(private readonly carsService: CarsService) {}

  @Public()
  @Get('car-tags')
  @ApiOperation({ summary: 'Get filter tags (types, capacities, price range)' })
  getCarTags() {
    return this.carsService.getCarTags();
  }

  @Public()
  @Get('locations')
  @ApiOperation({ summary: 'Get available pickup/dropoff locations' })
  getLocations() {
    return this.carsService.getLocations();
  }

  @Public()
  @Get('cars')
  @ApiOperation({ summary: 'List cars with filters, search, and pagination' })
  findAll(@Query() query: ListCarsQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.carsService.findAll(query, user?.id);
  }

  @Get('cars/favorites')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List favorite cars of the authenticated user' })
  findFavorites(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListFavoritesQueryDto,
  ) {
    return this.carsService.findFavorites(user.id, query);
  }

  @Public()
  @Get('cars/:id/availability')
  @ApiOperation({ summary: 'Get booked date ranges for a car' })
  getCarAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: CarAvailabilityQueryDto,
  ) {
    return this.carsService.getCarAvailability(id, query);
  }

  @Public()
  @Get('cars/:id')
  @ApiOperation({ summary: 'Get car details by ID' })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthenticatedUser) {
    return this.carsService.findOne(id, user?.id);
  }

  @Post('cars/:id/favorite')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Favorite a car for the authenticated user' })
  favoriteCar(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.carsService.favoriteCar(user.id, id);
  }

  @Delete('cars/:id/favorite')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Unfavorite a car for the authenticated user' })
  unfavoriteCar(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.carsService.unfavoriteCar(user.id, id);
  }

  @Roles('admin')
  @Post('cars')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new car (admin only)' })
  create(@Body() dto: CreateCarDto) {
    return this.carsService.create(dto);
  }

  @Roles('admin')
  @Patch('cars/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing car (admin only)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCarDto) {
    return this.carsService.update(id, dto);
  }

  @Roles('admin')
  @Delete('cars/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a car (admin only; soft-disables if it has rental orders)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.carsService.remove(id);
  }

  @Roles('admin')
  @Post('cars/upload')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a car image file to backend storage (admin only)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file', carImageMulterOptions))
  uploadStandaloneImage(@UploadedFile() file: Express.Multer.File) {
    return this.carsService.uploadStandaloneImage(file);
  }

  @Roles('admin')
  @Post('cars/:id/images')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload and attach an image to a specific car (admin only)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        title: { type: 'string' },
        content: { type: 'string' },
        sort_order: { type: 'integer' },
        is_thumbnail: { type: 'boolean' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file', carImageMulterOptions))
  uploadCarImage(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: UploadCarImageDto,
  ) {
    return this.carsService.addCarImage(id, file, dto);
  }

  @Roles('admin')
  @Delete('cars/:id/images/:imageId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an image attached to a car (admin only)' })
  deleteCarImage(
    @Param('id', ParseIntPipe) id: number,
    @Param('imageId', ParseIntPipe) imageId: number,
  ) {
    return this.carsService.deleteCarImage(id, imageId);
  }

  // Legacy aliases used by redux productService.ts
  @Public()
  @Get('product/car/recommend')
  @ApiOperation({ summary: 'Get recommended cars (legacy alias)' })
  findRecommended(@Query() query: ListCarsQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    query.filter = 'recommended';
    return this.carsService.findAll(query, user?.id);
  }

  @Public()
  @Get('product/car')
  @ApiOperation({ summary: 'List cars (legacy alias)' })
  findAllLegacy(@Query() query: ListCarsQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.carsService.findAll(query, user?.id);
  }

  @Public()
  @Get('product/car/:id')
  @ApiOperation({ summary: 'Get car details by ID (legacy alias)' })
  findOneLegacy(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthenticatedUser) {
    return this.carsService.findOne(id, user?.id);
  }
}
