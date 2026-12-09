import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import {
  CreateReviewDto,
  ListMyReviewsQueryDto,
  ListReviewsQueryDto,
  ReviewEligibilityQueryDto,
  UpdateReviewDto,
} from './dto/reviews.dto.js';
import { ReviewsService } from './reviews.service.js';

@ApiTags('Reviews')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List reviews for a car' })
  findByCar(@Query() query: ListReviewsQueryDto) {
    return this.reviewsService.findByCar(query);
  }

  @Get('eligibility')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check if the authenticated user is eligible to review a car' })
  checkEligibility(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ReviewEligibilityQueryDto,
  ) {
    return this.reviewsService.checkEligibility(user.id, query.car_id);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List reviews written by the authenticated user' })
  findMine(@CurrentUser() user: AuthenticatedUser, @Query() query: ListMyReviewsQueryDto) {
    return this.reviewsService.findByUser(user.id, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get a single review by ID' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.findOne(id);
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a review for a car (requires a paid rental order for the car)' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateReviewDto) {
    return this.reviewsService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing review (owner or admin)' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(user, id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete an existing review (owner or admin)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.remove(user, id);
  }
}
