import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { count, desc, eq, sql } from 'drizzle-orm';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import { cars, reviews, users } from '../database/schema/index.js';
import type { CreateReviewDto, ListReviewsQueryDto } from './dto/reviews.dto.js';

export interface CarReviewItemResponse {
  user_id: number;
  avatar_url: string;
  user_name: string;
  user_job: string;
  content: string;
  rating: number;
  created_at: string;
}

export interface ListCarReviewsResponse {
  items: CarReviewItemResponse[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
  total_review: number;
}

@Injectable()
export class ReviewsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  async findByCar(
    query: ListReviewsQueryDto,
  ): Promise<{ message: string; data: ListCarReviewsResponse }> {
    const limit = query.limit ?? 4;
    const page = Math.max(1, query.offset ?? 1);
    const skip = (page - 1) * limit;

    const [totalRows, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(reviews)
        .where(eq(reviews.carId, query.car_id)),
      this.db
        .select()
        .from(reviews)
        .where(eq(reviews.carId, query.car_id))
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => ({
          user_id: row.id,
          avatar_url: row.avatarUrl,
          user_name: row.userName,
          user_job: row.userJob,
          content: row.content,
          rating: row.rating,
          created_at: this.formatReviewDate(row.createdAt),
        })),
        pagination: {
          total,
          limit,
          offset: page,
        },
        total_review: total,
      },
    };
  }

  async create(userId: string, dto: CreateReviewDto) {
    const [car] = await this.db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.id, dto.car_id))
      .limit(1);

    if (!car) {
      throw new NotFoundException(`Car #${dto.car_id} not found`);
    }

    const [user] = await this.db
      .select({ fullName: users.fullName, avatarUrl: users.avatarUrl })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const [created] = await this.db
      .insert(reviews)
      .values({
        carId: dto.car_id,
        userId,
        userName: user?.fullName ?? 'Customer',
        userJob: dto.user_job?.trim() || 'Customer',
        avatarUrl: user?.avatarUrl ?? '/images/avatar-default.png',
        content: dto.content.trim(),
        rating: dto.rating,
      })
      .returning();

    const [avgRow] = await this.db
      .select({ avg: sql<number>`coalesce(round(avg(${reviews.rating})::numeric, 1), 0)::float` })
      .from(reviews)
      .where(eq(reviews.carId, dto.car_id));

    await this.db
      .update(cars)
      .set({ avgRating: Number(avgRow?.avg ?? dto.rating) })
      .where(eq(cars.id, dto.car_id));

    return {
      message: 'Success',
      data: {
        user_id: created.id,
        avatar_url: created.avatarUrl,
        user_name: created.userName,
        user_job: created.userJob,
        content: created.content,
        rating: created.rating,
        created_at: this.formatReviewDate(created.createdAt),
      },
    };
  }

  private formatReviewDate(date: Date): string {
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }
}
