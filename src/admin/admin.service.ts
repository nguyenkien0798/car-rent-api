import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { formatIsoDate, parseRentalDate } from '../common/date-range.util.js';
import { t } from '../common/i18n/messages.js';
import { getRequestLang } from '../common/i18n/request-lang.context.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import {
  cars,
  coupons,
  orderItems,
  orders,
  refreshTokens,
  reviews,
  users,
  type Coupon,
  type OrderStatus,
  type User,
} from '../database/schema/index.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { OrdersService } from '../orders/orders.service.js';
import type {
  AdminListCouponsQueryDto,
  AdminListKycQueryDto,
  AdminListOrdersQueryDto,
  AdminListReviewsQueryDto,
  AdminListUsersQueryDto,
  AdminReviewKycDto,
  AdminStatsQueryDto,
  AdminUpdateUserDto,
  CreateCouponDto,
  UpdateCouponDto,
  UpdateOrderStatusDto,
} from './dto/admin.dto.js';

@Injectable()
export class AdminService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly notificationsService?: NotificationsService,
    private readonly ordersService?: OrdersService,
  ) {}

  async listOrders(query: AdminListOrdersQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (query.status) {
      conditions.push(eq(orders.status, query.status));
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(orders.code, pattern),
        ilike(orders.customerName, pattern),
        ilike(orders.phoneNumber, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRows, orderRows] = await Promise.all([
      this.db.select({ total: count() }).from(orders).where(whereClause),
      this.db
        .select()
        .from(orders)
        .where(whereClause)
        .orderBy(desc(orders.createdAt), desc(orders.id))
        .limit(limit)
        .offset(offset),
    ]);

    const orderIds = orderRows.map((o) => o.id);
    const allItems =
      orderIds.length > 0
        ? await this.db
            .select()
            .from(orderItems)
            .where(inArray(orderItems.orderId, orderIds))
        : [];

    const itemsByOrderId = new Map<number, typeof allItems>();
    for (const item of allItems) {
      const list = itemsByOrderId.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrderId.set(item.orderId, list);
    }

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: orderRows.map((order) => ({
          id: order.id,
          code: order.code,
          user_id: order.userId,
          customer_name: order.customerName,
          phone_number: order.phoneNumber,
          status: order.status,
          payment_method: order.paymentMethodName,
          subtotal: order.subtotal,
          coupon_discount: order.couponDiscount,
          tax: order.tax,
          total: order.total,
          created_at: order.createdAt.toISOString(),
          items: (itemsByOrderId.get(order.id) ?? []).map((item) => {
            const parsedPickup = parseRentalDate(item.pickupDate);
            const parsedDropoff = parseRentalDate(item.dropoffDate);
            return {
              car_id: item.carId,
              car_name: item.carName,
              pickup_date: parsedPickup ? formatIsoDate(parsedPickup) : item.pickupDate,
              dropoff_date: parsedDropoff ? formatIsoDate(parsedDropoff) : item.dropoffDate,
              daily_price: item.salePrice > 0 ? item.salePrice : item.price,
            };
          }),
        })),
        pagination: {
          total,
          limit,
          offset,
        },
      },
    };
  }

  async updateOrderStatus(orderId: number, dto: UpdateOrderStatusDto) {
    const [existing] = await this.db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    const [updated] = await this.db
      .update(orders)
      .set({ status: dto.status })
      .where(eq(orders.id, orderId))
      .returning();

    if (this.notificationsService) {
      const lang = getRequestLang();
      const statusLabelMap: Record<OrderStatus, string> =
        lang === 'vi'
          ? {
              open: 'Mở (Open)',
              pending: 'Chờ thanh toán (Pending)',
              paid: 'Đã thanh toán (Paid)',
              cancelled: 'Đã hủy (Cancelled)',
            }
          : {
              open: 'Open',
              pending: 'Pending',
              paid: 'Paid',
              cancelled: 'Cancelled',
            };
      await this.notificationsService
        .create({
          userId: updated.userId,
          type: 'order_status_updated',
          title: t('NOTIF_ORDER_STATUS_TITLE', { code: updated.code }),
          message: t('NOTIF_ORDER_STATUS_BODY', {
            code: updated.code,
            status: statusLabelMap[updated.status],
          }),
          link: `/orders/${updated.id}`,
        })
        .catch(() => undefined);
    }

    if (updated.status === 'paid' && this.ordersService) {
      await this.ordersService
        .awardLoyaltyPointsForOrder(updated.id, updated.userId, updated.code, updated.total)
        .catch(() => undefined);
    }

    if (
      existing.status !== 'cancelled' &&
      updated.status === 'cancelled' &&
      existing.pointsUsed > 0 &&
      this.ordersService
    ) {
      await this.ordersService
        .refundRedeemedPoints(updated.userId, updated.id, updated.code, existing.pointsUsed)
        .catch(() => undefined);
    }

    return {
      message: 'Success',
      data: {
        id: updated.id,
        code: updated.code,
        status: updated.status,
      },
    };
  }

  async getStats(query: AdminStatsQueryDto) {
    const now = new Date();
    const year = query.year ?? now.getUTCFullYear();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfNextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const startOfYear = new Date(Date.UTC(year, 0, 1));
    const startOfNextYear = new Date(Date.UTC(year + 1, 0, 1));

    const [
      carCountRows,
      userCountRows,
      statusRows,
      thisMonthOrderRows,
      revenueTotalRows,
      revenueMonthRows,
      bookedCarsMonthRows,
      monthlyRows,
      topCarRows,
    ] = await Promise.all([
      this.db.select({ total: count() }).from(cars),
      this.db.select({ total: count() }).from(users),
      this.db
        .select({
          status: orders.status,
          total: sql<number>`count(*)::int`,
        })
        .from(orders)
        .groupBy(orders.status),
      this.db
        .select({ total: count() })
        .from(orders)
        .where(and(gte(orders.createdAt, startOfMonth), lt(orders.createdAt, startOfNextMonth))),
      this.db
        .select({
          revenue: sql<number>`coalesce(sum(${orders.total}), 0)::float`,
        })
        .from(orders)
        .where(eq(orders.status, 'paid')),
      this.db
        .select({
          revenue: sql<number>`coalesce(sum(${orders.total}), 0)::float`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.status, 'paid'),
            gte(orders.createdAt, startOfMonth),
            lt(orders.createdAt, startOfNextMonth),
          ),
        ),
      this.db
        .select({
          bookedCars: sql<number>`count(distinct ${orderItems.carId})::int`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(
          and(
            inArray(orders.status, ['open', 'pending', 'paid']),
            gte(orders.createdAt, startOfMonth),
            lt(orders.createdAt, startOfNextMonth),
          ),
        ),
      this.db
        .select({
          month: sql<number>`extract(month from ${orders.createdAt})::int`,
          revenue: sql<number>`coalesce(sum(${orders.total}), 0)::float`,
          orders: sql<number>`count(*)::int`,
        })
        .from(orders)
        .where(
          and(
            eq(orders.status, 'paid'),
            gte(orders.createdAt, startOfYear),
            lt(orders.createdAt, startOfNextYear),
          ),
        )
        .groupBy(sql`extract(month from ${orders.createdAt})`)
        .orderBy(sql`extract(month from ${orders.createdAt})`),
      this.db
        .select({
          carId: cars.id,
          carName: cars.name,
          brand: cars.brand,
          totalOrders: sql<number>`count(distinct ${orders.id})::int`,
          revenue: sql<number>`coalesce(sum(${orders.total}), 0)::float`,
        })
        .from(orderItems)
        .innerJoin(orders, and(eq(orderItems.orderId, orders.id), eq(orders.status, 'paid')))
        .innerJoin(cars, eq(orderItems.carId, cars.id))
        .groupBy(cars.id, cars.name, cars.brand)
        .orderBy(desc(sql`count(distinct ${orders.id})`), desc(sql`coalesce(sum(${orders.total}), 0)`))
        .limit(5),
    ]);

    const totalCars = Number(carCountRows[0]?.total ?? 0);
    const totalUsers = Number(userCountRows[0]?.total ?? 0);

    const ordersByStatus: Record<OrderStatus, number> = {
      open: 0,
      pending: 0,
      paid: 0,
      cancelled: 0,
    };
    let totalOrders = 0;
    for (const row of statusRows) {
      const cnt = Number(row.total);
      ordersByStatus[row.status] = cnt;
      totalOrders += cnt;
    }

    const ordersThisMonth = Number(thisMonthOrderRows[0]?.total ?? 0);
    const revenueTotal = this.roundMoney(Number(revenueTotalRows[0]?.revenue ?? 0));
    const revenueThisMonth = this.roundMoney(Number(revenueMonthRows[0]?.revenue ?? 0));
    const bookedCarsThisMonth = Number(bookedCarsMonthRows[0]?.bookedCars ?? 0);
    const utilizationRate =
      totalCars > 0 ? Math.min(100, Math.round((bookedCarsThisMonth / totalCars) * 1000) / 10) : 0;

    const monthMap = new Map(
      monthlyRows.map((row) => [
        Number(row.month),
        {
          revenue: this.roundMoney(Number(row.revenue)),
          orders: Number(row.orders),
        },
      ]),
    );

    const monthlyRevenue = Array.from({ length: 12 }, (_, idx) => {
      const month = idx + 1;
      const entry = monthMap.get(month);
      return {
        month,
        revenue: entry?.revenue ?? 0,
        orders: entry?.orders ?? 0,
      };
    });

    return {
      message: 'Success',
      data: {
        summary: {
          total_cars: totalCars,
          total_users: totalUsers,
          total_orders: totalOrders,
          orders_this_month: ordersThisMonth,
          revenue_total: revenueTotal,
          revenue_this_month: revenueThisMonth,
          utilization_rate: utilizationRate,
        },
        orders_by_status: ordersByStatus,
        monthly_revenue: monthlyRevenue,
        top_cars: topCarRows.map((row) => ({
          car_id: row.carId,
          car_name: row.carName,
          brand: row.brand,
          total_orders: Number(row.totalOrders),
          revenue: this.roundMoney(Number(row.revenue)),
        })),
      },
    };
  }

  async listCoupons(query: AdminListCouponsQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (query.search?.trim()) {
      conditions.push(ilike(coupons.code, `%${query.search.trim()}%`));
    }
    if (query.is_active !== undefined) {
      conditions.push(eq(coupons.isActive, query.is_active));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRows, rows] = await Promise.all([
      this.db.select({ total: count() }).from(coupons).where(whereClause),
      this.db
        .select()
        .from(coupons)
        .where(whereClause)
        .orderBy(desc(coupons.createdAt), desc(coupons.id))
        .limit(limit)
        .offset(offset),
    ]);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => this.mapCoupon(row)),
        pagination: {
          total: Number(totalRows[0]?.total ?? 0),
          limit,
          offset,
        },
      },
    };
  }

  async createCoupon(dto: CreateCouponDto) {
    if (dto.discount_type === 'percent' && dto.discount_value > 100) {
      throw new BadRequestException(t('COUPON_PERCENT_OVER_100'));
    }

    const code = dto.code.trim().toUpperCase();
    if (!code) {
      throw new BadRequestException(t('COUPON_CODE_REQUIRED'));
    }

    try {
      const [created] = await this.db
        .insert(coupons)
        .values({
          code,
          type: dto.discount_type,
          amount: dto.discount_value,
          minOrderAmount: dto.min_order_amount ?? 0,
          maxDiscount: dto.max_discount ?? null,
          quantity: dto.usage_limit ?? 100,
          expiresAt: dto.expires_at ? new Date(dto.expires_at) : null,
          isActive: dto.is_active ?? true,
        })
        .returning();

      return {
        message: 'Success',
        data: this.mapCoupon(created),
      };
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(t('COUPON_CODE_EXISTS', { code }));
      }
      throw error;
    }
  }

  async updateCoupon(id: number, dto: UpdateCouponDto) {
    const [existing] = await this.db
      .select()
      .from(coupons)
      .where(eq(coupons.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('COUPON_NOT_FOUND', { id }));
    }

    const nextType = dto.discount_type ?? existing.type;
    const nextValue = dto.discount_value ?? existing.amount;
    if (nextType === 'percent' && nextValue > 100) {
      throw new BadRequestException(t('COUPON_PERCENT_OVER_100'));
    }

    const updateFields: Partial<typeof coupons.$inferInsert> = {};
    if (dto.code !== undefined) updateFields.code = dto.code.trim().toUpperCase();
    if (dto.discount_type !== undefined) updateFields.type = dto.discount_type;
    if (dto.discount_value !== undefined) updateFields.amount = dto.discount_value;
    if (dto.min_order_amount !== undefined) updateFields.minOrderAmount = dto.min_order_amount;
    if (dto.max_discount !== undefined) updateFields.maxDiscount = dto.max_discount;
    if (dto.usage_limit !== undefined) updateFields.quantity = dto.usage_limit;
    if (dto.expires_at !== undefined) {
      updateFields.expiresAt = dto.expires_at ? new Date(dto.expires_at) : null;
    }
    if (dto.is_active !== undefined) updateFields.isActive = dto.is_active;

    if (Object.keys(updateFields).length === 0) {
      throw new BadRequestException(t('COUPON_EMPTY_UPDATE'));
    }

    try {
      const [updated] = await this.db
        .update(coupons)
        .set(updateFields)
        .where(eq(coupons.id, id))
        .returning();

      return {
        message: 'Success',
        data: this.mapCoupon(updated),
      };
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          t('COUPON_CODE_EXISTS', { code: updateFields.code ?? '' }),
        );
      }
      throw error;
    }
  }

  async deleteCoupon(id: number) {
    const [deleted] = await this.db
      .delete(coupons)
      .where(eq(coupons.id, id))
      .returning({ id: coupons.id, code: coupons.code });

    if (!deleted) {
      throw new NotFoundException(t('COUPON_NOT_FOUND', { id }));
    }

    return {
      message: 'Success',
      data: deleted,
    };
  }

  async listUsers(query: AdminListUsersQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (query.role) {
      conditions.push(eq(users.role, query.role));
    }
    if (query.is_active !== undefined) {
      conditions.push(eq(users.isActive, query.is_active));
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(users.email, pattern),
        ilike(users.fullName, pattern),
        ilike(users.phone, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRows, rows] = await Promise.all([
      this.db.select({ total: count() }).from(users).where(whereClause),
      this.db
        .select()
        .from(users)
        .where(whereClause)
        .orderBy(desc(users.createdAt))
        .limit(limit)
        .offset(offset),
    ]);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => this.mapUser(row)),
        pagination: {
          total: Number(totalRows[0]?.total ?? 0),
          limit,
          offset,
        },
      },
    };
  }

  async updateUser(admin: AuthenticatedUser, userId: string, dto: AdminUpdateUserDto) {
    if (dto.role === undefined && dto.is_active === undefined) {
      throw new BadRequestException(t('ADMIN_USER_EMPTY_UPDATE'));
    }

    if (admin.id === userId) {
      if (dto.is_active === false) {
        throw new BadRequestException(t('ADMIN_USER_SELF_DEACTIVATE'));
      }
      if (dto.role === 'user') {
        throw new BadRequestException(t('ADMIN_USER_SELF_DEMOTE'));
      }
    }

    const [existing] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('AUTH_USER_NOT_FOUND'));
    }

    const updateFields: Partial<typeof users.$inferInsert> = {};
    if (dto.role !== undefined) updateFields.role = dto.role;
    if (dto.is_active !== undefined) updateFields.isActive = dto.is_active;

    const [updated] = await this.db
      .update(users)
      .set(updateFields)
      .where(eq(users.id, userId))
      .returning();

    if (dto.is_active === false) {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    }

    return {
      message: 'Success',
      data: this.mapUser(updated),
    };
  }

  async listReviews(query: AdminListReviewsQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (query.car_id !== undefined) {
      conditions.push(eq(reviews.carId, query.car_id));
    }
    if (query.rating !== undefined) {
      conditions.push(eq(reviews.rating, query.rating));
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(reviews.content, pattern),
        ilike(reviews.userName, pattern),
        ilike(cars.name, pattern),
        ilike(users.email, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRows, rows] = await Promise.all([
      this.db
        .select({ total: count() })
        .from(reviews)
        .innerJoin(cars, eq(reviews.carId, cars.id))
        .leftJoin(users, eq(reviews.userId, users.id))
        .where(whereClause),
      this.db
        .select({
          id: reviews.id,
          carId: reviews.carId,
          carName: cars.name,
          userId: reviews.userId,
          userName: reviews.userName,
          userEmail: users.email,
          userJob: reviews.userJob,
          avatarUrl: reviews.avatarUrl,
          content: reviews.content,
          rating: reviews.rating,
          createdAt: reviews.createdAt,
        })
        .from(reviews)
        .innerJoin(cars, eq(reviews.carId, cars.id))
        .leftJoin(users, eq(reviews.userId, users.id))
        .where(whereClause)
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(limit)
        .offset(offset),
    ]);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => ({
          id: row.id,
          car_id: row.carId,
          car_name: row.carName,
          user_id: row.userId,
          user_name: row.userName,
          user_email: row.userEmail ?? null,
          user_job: row.userJob,
          avatar_url: row.avatarUrl,
          content: row.content,
          rating: row.rating,
          created_at: row.createdAt.toISOString(),
        })),
        pagination: {
          total: Number(totalRows[0]?.total ?? 0),
          limit,
          offset,
        },
      },
    };
  }

  async deleteReview(id: number) {
    const [existing] = await this.db
      .select({ id: reviews.id, carId: reviews.carId })
      .from(reviews)
      .where(eq(reviews.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('REVIEW_NOT_FOUND', { id }));
    }

    await this.db.delete(reviews).where(eq(reviews.id, id));

    const [avgRow] = await this.db
      .select({ avg: sql<number>`coalesce(round(avg(${reviews.rating})::numeric, 1), 0)::float` })
      .from(reviews)
      .where(eq(reviews.carId, existing.carId));

    await this.db
      .update(cars)
      .set({ avgRating: Number(avgRow?.avg ?? 0) })
      .where(eq(cars.id, existing.carId));

    return {
      message: 'Success',
      data: {
        id: existing.id,
        car_id: existing.carId,
      },
    };
  }

  async listKyc(query: AdminListKycQueryDto) {
    const limit = query.limit ?? 20;
    const page = Math.max(1, query.page ?? 1);
    const offset = (page - 1) * limit;

    const whereClause = query.kyc_status
      ? eq(users.kycStatus, query.kyc_status)
      : ne(users.kycStatus, 'none');

    const [totalRows, rows] = await Promise.all([
      this.db.select({ total: count() }).from(users).where(whereClause),
      this.db
        .select()
        .from(users)
        .where(whereClause)
        .orderBy(desc(users.updatedAt))
        .limit(limit)
        .offset(offset),
    ]);

    return {
      message: 'Success',
      data: {
        items: rows.map((row) => this.mapUser(row)),
        pagination: {
          total: Number(totalRows[0]?.total ?? 0),
          limit,
          offset,
        },
      },
    };
  }

  async reviewKyc(userId: string, dto: AdminReviewKycDto) {
    const [existing] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(t('AUTH_USER_NOT_FOUND'));
    }

    const note = dto.note?.trim() || null;

    const [updated] = await this.db
      .update(users)
      .set({
        kycStatus: dto.status,
        kycNote: note,
      })
      .where(eq(users.id, userId))
      .returning();

    if (this.notificationsService) {
      const isApproved = dto.status === 'approved';
      const noteText = note ? ` ${note}` : '';
      await this.notificationsService
        .create({
          userId: updated.id,
          type: isApproved ? 'kyc_approved' : 'kyc_rejected',
          title: t(isApproved ? 'NOTIF_KYC_APPROVED_TITLE' : 'NOTIF_KYC_REJECTED_TITLE'),
          message: isApproved
            ? t('NOTIF_KYC_APPROVED_BODY')
            : t('NOTIF_KYC_REJECTED_BODY', { note: noteText }),
          link: '/profile',
        })
        .catch(() => undefined);
    }

    return {
      message: 'Success',
      data: this.mapUser(updated),
    };
  }

  private mapUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      full_name: user.fullName,
      phone: user.phone,
      avatar_url: user.avatarUrl,
      license_number: user.licenseNumber ?? null,
      license_image_url: user.licenseImageUrl ?? null,
      kyc_status: user.kycStatus ?? 'none',
      kyc_note: user.kycNote ?? null,
      loyalty_points: user.loyaltyPoints ?? 0,
      role: user.role,
      is_active: user.isActive,
      created_at: user.createdAt.toISOString(),
      updated_at: user.updatedAt.toISOString(),
    };
  }

  private mapCoupon(row: Coupon) {
    return {
      id: row.id,
      code: row.code,
      discount_type: row.type,
      discount_value: row.amount,
      min_order_amount: row.minOrderAmount,
      max_discount: row.maxDiscount,
      usage_limit: row.quantity,
      used_count: row.usedCount,
      expires_at: row.expiresAt ? row.expiresAt.toISOString() : null,
      is_active: row.isActive,
      created_at: row.createdAt.toISOString(),
    };
  }

  private isUniqueViolation(error: unknown): boolean {
    let current: unknown = error;
    while (current && typeof current === 'object') {
      if ('code' in current && (current as { code?: unknown }).code === '23505') {
        return true;
      }
      current = 'cause' in current ? (current as { cause?: unknown }).cause : undefined;
    }
    return false;
  }

  private roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
