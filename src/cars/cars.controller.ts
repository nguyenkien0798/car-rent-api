import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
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
import { diskStorage } from 'multer';
import { Public } from '../auth/decorators/public.decorator.js';
import { resolveAssetUrl } from '../common/asset-url.util.js';
import { CarsService } from './cars.service.js';
import { CreateCarDto } from './dto/create-car.dto.js';
import { ListCarsQueryDto } from './dto/list-cars-query.dto.js';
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
  storage: diskStorage({
    destination: (_req, _file, cb) => {
      const dest = join(process.cwd(), 'uploads', 'cars');
      mkdirSync(dest, { recursive: true });
      cb(null, dest);
    },
    filename: (_req, file, cb) => {
      const ext = extname(file.originalname).toLowerCase() || '.png';
      const uniqueName = `car-${Date.now()}-${randomBytes(6).toString('hex')}${ext}`;
      cb(null, uniqueName);
    },
  }),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
  fileFilter: (
    _req: unknown,
    file: Express.Multer.File,
    cb: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new BadRequestException('Only image files (jpeg, png, webp, avif, svg) are allowed'), false);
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
  findAll(@Query() query: ListCarsQueryDto) {
    return this.carsService.findAll(query);
  }

  @Public()
  @Get('cars/:id')
  @ApiOperation({ summary: 'Get car details by ID' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.carsService.findOne(id);
  }

  @Post('cars')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new car' })
  create(@Body() dto: CreateCarDto) {
    return this.carsService.create(dto);
  }

  @Patch('cars/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing car' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCarDto) {
    return this.carsService.update(id, dto);
  }

  @Delete('cars/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a car (or soft-disable if it has rental orders)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.carsService.remove(id);
  }

  @Post('cars/upload')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a car image file to backend storage' })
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
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    const path = `/uploads/cars/${file.filename}`;
    return {
      message: 'Success',
      data: {
        filename: file.filename,
        path,
        url: resolveAssetUrl(path),
        mimetype: file.mimetype,
        size: file.size,
      },
    };
  }

  @Post('cars/:id/images')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload and attach an image to a specific car' })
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

  @Delete('cars/:id/images/:imageId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an image attached to a car' })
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
  findRecommended(@Query() query: ListCarsQueryDto) {
    query.filter = 'recommended';
    return this.carsService.findAll(query);
  }

  @Public()
  @Get('product/car')
  @ApiOperation({ summary: 'List cars (legacy alias)' })
  findAllLegacy(@Query() query: ListCarsQueryDto) {
    return this.carsService.findAll(query);
  }

  @Public()
  @Get('product/car/:id')
  @ApiOperation({ summary: 'Get car details by ID (legacy alias)' })
  findOneLegacy(@Param('id', ParseIntPipe) id: number) {
    return this.carsService.findOne(id);
  }
}
