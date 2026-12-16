import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { resolveAssetUrl } from '../common/asset-url.util.js';
import { parseRentalDate, rangesOverlap } from '../common/date-range.util.js';
import { t } from '../common/i18n/messages.js';
import type { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface.js';
import { DRIZZLE_DB, type DrizzleDB } from '../database/database.module.js';
import {
  addons,
  cars,
  coupons,
  locations,
  orderAddons,
  orderItems,
  orders,
  type Addon,
  type Coupon,
} from '../database/schema/index.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type {
  CreateOrderDto,
  ListOrdersQueryDto,
  PreviewOrderDto,
} from './dto/orders.dto.js';
import { PaypalService } from './paypal.service.js';

const PAYMENT_METHOD_NAMES: Record<number, string> = {
  1: 'PayPal',
  2: 'COD',
  3: 'VietQR',
};

const EMPTY_COUPON = {
  code: '',
  type: '',
  amount: 0,
  Quantity: 0,
};

@Injectable()
export class OrdersService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly paypalService: PaypalService,
    private readonly notificationsService?: NotificationsService,
  ) {}

  async listAddons() {
    const rows = await this.db
      .select()
      .from(addons)
      .where(eq(addons.isActive, true))
      .orderBy(asc(addons.id));

    return {
      message: 'Success',
      data: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        price_per_day: row.pricePerDay,
        is_active: row.isActive,
      })),
    };
  }

  async preview(dto: PreviewOrderDto) {
    const carIds = Array.from(new Set(dto.items.map((item) => item.id)));
    const carRows = await this.db.select().from(cars).where(inArray(cars.id, carIds));
    const carMap = new Map(carRows.map((car) => [car.id, car]));

    for (const id of carIds) {
      if (!carMap.has(id)) {
        throw new NotFoundException(t('CAR_NOT_FOUND', { id }));
      }
    }

    let carsSubtotal = 0;
    let totalRentalDays = 0;
    const summaryItems = dto.items.map((item) => {
      const car = carMap.get(item.id)!;
      const days = this.calculateRentalDays(item.pickup_date, item.dropoff_date);
      totalRentalDays += days;
      const unitPrice = car.salePrice > 0 ? car.salePrice : car.price;
      carsSubtotal += unitPrice * days;

      return {
        id: car.id,
        name: car.name,
        thumbnail_url: resolveAssetUrl(car.thumbnailUrl),
        price: car.price,
        sale_price: car.salePrice,
        avg_rating: car.avgRating,
      };
    });

    const rentalDays = Math.max(1, totalRentalDays);
    const { preparedAddons, addonsTotal } = await this.resolveAddons(dto.addon_ids, rentalDays);
    const subtotal = this.roundMoney(carsSubtotal + addonsTotal);

    const rawCouponCode = (dto.coupon_code ?? dto.items[0]?.coupon_code ?? '').trim();
    let appliedCoupon: Coupon | null = null;
    let couponDiscount = 0;

    if (rawCouponCode) {
      appliedCoupon = await this.validateCoupon(rawCouponCode, this.db, subtotal);
      couponDiscount = this.computeCouponDiscount(subtotal, appliedCoupon);
    }

    const tax = 0;
    const total = this.roundMoney(Math.max(0, subtotal - couponDiscount + tax));

    return {
      message: 'Success',
      data: {
        items: summaryItems,
        addons: preparedAddons.map((a) => ({
          id: a.addonId,
          code: a.addonCode,
          name: a.addonName,
          price_per_day: a.pricePerDay,
          days: a.days,
          total: a.total,
        })),
        addons_total: addonsTotal,
        coupons: appliedCoupon
          ? {
              code: appliedCoupon.code,
              type: appliedCoupon.type,
              amount: appliedCoupon.amount,
              Quantity: appliedCoupon.quantity,
            }
          : EMPTY_COUPON,
        tax,
        subtotal,
        total,
      },
    };
  }

  async create(userId: string, dto: CreateOrderDto) {
    const carIds = Array.from(new Set(dto.items.map((item) => item.id))).sort((a, b) => a - b);
    const locationIds = Array.from(
      new Set(
        dto.items
          .flatMap((item) => [Number(item.pickup_location_id), Number(item.dropoff_location_id)])
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    );

    const [carRows, locationRows] = await Promise.all([
      this.db.select().from(cars).where(inArray(cars.id, carIds)),
      locationIds.length > 0
        ? this.db.select().from(locations).where(inArray(locations.id, locationIds))
        : Promise.resolve([]),
    ]);

    const carMap = new Map(carRows.map((c) => [c.id, c]));
    const locationMap = new Map(locationRows.map((l) => [l.id, l]));

    for (const id of carIds) {
      if (!carMap.has(id)) {
        throw new NotFoundException(t('CAR_NOT_FOUND', { id }));
      }
    }

    // Fast pre-check before calling external payment APIs
    await this.assertNoBookingConflicts(dto.items, carIds, this.db);

    let carsSubtotal = 0;
    let totalRentalDays = 0;
    const preparedItems = dto.items.map((item) => {
      const car = carMap.get(item.id)!;
      const days = this.calculateRentalDays(item.pickup_date, item.dropoff_date);
      totalRentalDays += days;
      const unitPrice = car.salePrice > 0 ? car.salePrice : car.price;
      carsSubtotal += unitPrice * days;

      const pickupLocId = Number(item.pickup_location_id);
      const dropoffLocId = Number(item.dropoff_location_id);
      const pickupLocation = locationMap.get(pickupLocId)?.name ?? `Location #${item.pickup_location_id}`;
      const dropoffLocation =
        locationMap.get(dropoffLocId)?.name ?? `Location #${item.dropoff_location_id}`;

      return {
        carId: car.id,
        carName: car.name,
        carThumbnail: car.thumbnailUrl,
        price: car.price,
        salePrice: car.salePrice,
        pickupLocationId: locationMap.has(pickupLocId) ? pickupLocId : null,
        pickupLocation,
        pickupDate: item.pickup_date,
        dropoffLocationId: locationMap.has(dropoffLocId) ? dropoffLocId : null,
        dropoffLocation,
        dropoffDate: item.dropoff_date,
      };
    });

    const rentalDays = Math.max(1, totalRentalDays);
    const { preparedAddons, addonsTotal } = await this.resolveAddons(dto.addon_ids, rentalDays);
    const subtotal = this.roundMoney(carsSubtotal + addonsTotal);

    const rawCouponCode = (dto.coupon_code ?? '').trim();
    const paymentMethodName = PAYMENT_METHOD_NAMES[dto.payment_method_id] ?? 'COD';
    const isPaypal = dto.payment_method_id === 1;
    const isVietQr = dto.payment_method_id === 3;
    const orderCode = this.generateOrderCode();

    let previewDiscount = 0;
    if (rawCouponCode) {
      const coupon = await this.validateCoupon(rawCouponCode, this.db, subtotal);
      previewDiscount = this.computeCouponDiscount(subtotal, coupon);
    }

    const previewTax = 0;
    const previewTotal = this.roundMoney(Math.max(0, subtotal - previewDiscount + previewTax));

    let paymentOrderId: string | null = null;
    let approveUrl: string | null = null;

    if (isPaypal) {
      const paypalOrder = await this.paypalService.createOrder({
        amount: previewTotal,
        referenceId: orderCode,
        description: `Car rental order ${orderCode}`,
      });
      paymentOrderId = paypalOrder.id;
      approveUrl = paypalOrder.approveUrl;
    }

    const createdOrder = await this.db.transaction(async (tx) => {
      // Acquire row-level locks on target cars in sorted order to serialize concurrent bookings
      // and prevent deadlocks when multiple cars are booked in a single order
      await tx
        .select({ id: cars.id })
        .from(cars)
        .where(inArray(cars.id, carIds))
        .orderBy(asc(cars.id))
        .for('update');

      // Authoritative conflict check inside the locked transaction
      await this.assertNoBookingConflicts(dto.items, carIds, tx);

      let couponDiscount = 0;
      let appliedCouponCode: string | null = null;

      if (rawCouponCode) {
        const coupon = await this.validateCoupon(rawCouponCode, tx, subtotal);
        const [decremented] = await tx
          .update(coupons)
          .set({
            quantity: sql`${coupons.quantity} - 1`,
            usedCount: sql`${coupons.usedCount} + 1`,
          })
          .where(and(eq(coupons.id, coupon.id), gt(coupons.quantity, 0)))
          .returning();

        if (!decremented) {
          throw new BadRequestException({
            error_id: 'COUPON-0404',
            title: 'Invalid coupon',
            message: t('COUPON_OUT_OF_STOCK'),
          });
        }

        couponDiscount = this.computeCouponDiscount(subtotal, coupon);
        appliedCouponCode = coupon.code;
      }

      const tax = 0;
      const total = this.roundMoney(Math.max(0, subtotal - couponDiscount + tax));

      const [order] = await tx
        .insert(orders)
        .values({
          code: orderCode,
          userId,
          customerName: dto.customer_name.trim(),
          phoneNumber: dto.phone_number.trim(),
          address: dto.address.trim(),
          city: dto.city.trim(),
          paymentMethodId: dto.payment_method_id,
          paymentMethodName,
          paymentOrderId,
          couponCode: appliedCouponCode,
          status: isPaypal || isVietQr ? 'pending' : 'open',
          subtotal,
          addonsTotal,
          couponDiscount: this.roundMoney(couponDiscount),
          tax,
          total,
        })
        .returning();

      await tx.insert(orderItems).values(
        preparedItems.map((item) => ({
          orderId: order.id,
          ...item,
        })),
      );

      if (preparedAddons.length > 0) {
        await tx.insert(orderAddons).values(
          preparedAddons.map((addon) => ({
            orderId: order.id,
            ...addon,
          })),
        );
      }

      return order;
    });

    await this.notifySafe({
      userId,
      type: 'order_created',
      title: t('NOTIF_ORDER_CREATED_TITLE', { code: createdOrder.code }),
      message: t('NOTIF_ORDER_CREATED_BODY', { code: createdOrder.code, total: createdOrder.total }),
      link: `/orders/${createdOrder.id}`,
    });

    return {
      message: 'Success',
      data: {
        id: createdOrder.id,
        code: createdOrder.code,
        payment_order_id: createdOrder.paymentOrderId ?? String(createdOrder.id),
        approve_url: approveUrl,
        status: createdOrder.status,
        addons_total: createdOrder.addonsTotal,
        addons: preparedAddons.map((a) => ({
          id: a.addonId,
          code: a.addonCode,
          name: a.addonName,
          price_per_day: a.pricePerDay,
          days: a.days,
          total: a.total,
        })),
        total: createdOrder.total,
      },
    };
  }

  async findAllByUser(userId: string, query: ListOrdersQueryDto) {
    const limit = query.limit ?? 10;
    const page = Math.max(1, query.page ?? query.offset ?? 1);
    const skip = (page - 1) * limit;

    const [totalRows, orderRows] = await Promise.all([
      this.db.select({ total: count() }).from(orders).where(eq(orders.userId, userId)),
      this.db
        .select()
        .from(orders)
        .where(eq(orders.userId, userId))
        .orderBy(desc(orders.createdAt), desc(orders.id))
        .limit(limit)
        .offset(skip),
    ]);

    const total = Number(totalRows[0]?.total ?? 0);

    return {
      message: 'Success',
      data: {
        items: orderRows.map((order) => ({
          id: String(order.id),
          code: order.code,
          total: order.total,
          sale_price: order.subtotal,
          payment_method_name: order.paymentMethodName,
          status: order.status,
          created_at: order.createdAt.toISOString(),
        })),
        pagination: {
          total,
          limit,
          offset: page,
        },
      },
    };
  }

  async findOneByUser(userId: string, orderId: number) {
    const [order] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!order) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    const [items, addonRows] = await Promise.all([
      this.db.select().from(orderItems).where(eq(orderItems.orderId, order.id)),
      this.db.select().from(orderAddons).where(eq(orderAddons.orderId, order.id)),
    ]);

    return {
      message: 'Success',
      data: {
        id: order.id,
        code: order.code,
        customer_name: order.customerName,
        phone_number: order.phoneNumber,
        address: order.address,
        city: order.city,
        payment_method_name: order.paymentMethodName,
        status: order.status,
        subtotal: order.subtotal,
        addons_total: order.addonsTotal,
        coupon_discount: order.couponDiscount,
        tax: order.tax,
        total: order.total,
        created_at: order.createdAt.toISOString(),
        addons: addonRows.map((a) => ({
          id: a.addonId,
          code: a.addonCode,
          name: a.addonName,
          price_per_day: a.pricePerDay,
          days: a.days,
          total: a.total,
        })),
        items: items.map((item) => ({
          id: item.carId,
          name: item.carName,
          thumbnail: resolveAssetUrl(item.carThumbnail),
          price: item.price,
          sale_price: item.salePrice,
          pickup_location: item.pickupLocation,
          pickup_date: item.pickupDate,
          dropoff_location: item.dropoffLocation,
          dropoff_date: item.dropoffDate,
        })),
      },
    };
  }

  async getVietQrForOrder(user: AuthenticatedUser, orderId: number) {
    const whereClause =
      user.role === 'admin'
        ? eq(orders.id, orderId)
        : and(eq(orders.id, orderId), eq(orders.userId, user.id));

    const [order] = await this.db.select().from(orders).where(whereClause).limit(1);

    if (!order) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    const bankCode = (process.env.VIETQR_BANK_CODE ?? 'MB').trim().toUpperCase();
    const accountNumber = (process.env.VIETQR_ACCOUNT_NUMBER ?? '0901234567').trim();
    const accountName = (process.env.VIETQR_ACCOUNT_NAME ?? 'RENTGO CAR RENTAL').trim();
    const rate = Number(process.env.VIETQR_USD_TO_VND_RATE ?? 25000);
    const vndRate = Number.isFinite(rate) && rate > 0 ? rate : 25000;
    const amountVnd = Math.round(order.total * vndRate);
    const transferContent = `RENTGO ${order.code}`;

    const qrUrl = new URL(
      `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(accountNumber)}-compact2.png`,
    );
    qrUrl.searchParams.set('amount', String(amountVnd));
    qrUrl.searchParams.set('addInfo', transferContent);
    qrUrl.searchParams.set('accountName', accountName);

    return {
      message: 'Success',
      data: {
        order_id: order.id,
        order_code: order.code,
        status: order.status,
        bank_code: bankCode,
        account_number: accountNumber,
        account_name: accountName,
        amount: amountVnd,
        amount_usd: order.total,
        currency: 'VND',
        transfer_content: transferContent,
        qr_image_url: qrUrl.toString(),
      },
    };
  }

  async capturePayment(userId: string, orderReference: string) {
    const order = await this.findOrderByReference(userId, orderReference);

    if (order.status === 'cancelled') {
      throw new BadRequestException(t('ORDER_CAPTURE_CANCELLED'));
    }

    if (order.status === 'paid') {
      return {
        message: 'Success',
        data: {
          id: order.id,
          code: order.code,
          status: order.status,
        },
      };
    }

    if (order.paymentMethodId === 1 && order.paymentOrderId) {
      await this.paypalService.captureOrder(order.paymentOrderId);
    }

    const [updated] = await this.db
      .update(orders)
      .set({ status: 'paid' })
      .where(and(eq(orders.id, order.id), eq(orders.userId, userId)))
      .returning();

    await this.notifySafe({
      userId,
      type: 'payment_succeeded',
      title: t('NOTIF_PAYMENT_SUCCEEDED_TITLE', { code: updated.code }),
      message: t('NOTIF_PAYMENT_SUCCEEDED_BODY', { code: updated.code, total: updated.total }),
      link: `/orders/${updated.id}`,
    });

    return {
      message: 'Success',
      data: {
        id: updated.id,
        code: updated.code,
        status: updated.status,
      },
    };
  }

  async cancelOrder(userId: string, orderId: number) {
    const [order] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .limit(1);

    if (!order) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderId }));
    }

    if (order.status === 'paid') {
      throw new BadRequestException(t('ORDER_CANCEL_PAID'));
    }

    if (order.status === 'cancelled') {
      return {
        message: 'Success',
        data: {
          id: order.id,
          code: order.code,
          status: order.status,
        },
      };
    }

    const [updated] = await this.db
      .update(orders)
      .set({ status: 'cancelled' })
      .where(and(eq(orders.id, order.id), eq(orders.userId, userId)))
      .returning();

    if (order.couponCode) {
      await this.db
        .update(coupons)
        .set({ quantity: sql`${coupons.quantity} + 1` })
        .where(eq(coupons.code, order.couponCode));
    }

    await this.notifySafe({
      userId,
      type: 'order_cancelled',
      title: t('NOTIF_ORDER_CANCELLED_TITLE', { code: updated.code }),
      message: t('NOTIF_ORDER_CANCELLED_BODY', { code: updated.code }),
      link: `/orders/${updated.id}`,
    });

    return {
      message: 'Success',
      data: {
        id: updated.id,
        code: updated.code,
        status: updated.status,
      },
    };
  }

  async cancelPayment(userId: string, orderReference: string) {
    const order = await this.findOrderByReference(userId, orderReference);

    if (order.status === 'paid') {
      throw new BadRequestException(t('ORDER_CANCEL_PAID'));
    }

    const [updated] = await this.db
      .update(orders)
      .set({ status: 'cancelled' })
      .where(and(eq(orders.id, order.id), eq(orders.userId, userId)))
      .returning();

    await this.notifySafe({
      userId,
      type: 'order_cancelled',
      title: t('NOTIF_ORDER_CANCELLED_TITLE', { code: updated.code }),
      message: t('NOTIF_ORDER_CANCELLED_BODY', { code: updated.code }),
      link: `/orders/${updated.id}`,
    });

    return {
      message: 'Success',
      data: {
        id: updated.id,
        code: updated.code,
        status: updated.status,
      },
    };
  }

  private async resolveAddons(
    rawAddonIds: number[] | undefined,
    rentalDays: number,
  ): Promise<{
    preparedAddons: {
      addonId: number;
      addonCode: string;
      addonName: string;
      pricePerDay: number;
      days: number;
      total: number;
    }[];
    addonsTotal: number;
  }> {
    const uniqueIds = Array.from(new Set(rawAddonIds ?? [])).filter(
      (id) => Number.isInteger(id) && id > 0,
    );
    if (uniqueIds.length === 0) {
      return { preparedAddons: [], addonsTotal: 0 };
    }

    const addonRows: Addon[] = await this.db
      .select()
      .from(addons)
      .where(and(inArray(addons.id, uniqueIds), eq(addons.isActive, true)));

    if (addonRows.length !== uniqueIds.length) {
      throw new BadRequestException(t('ADDON_INVALID'));
    }

    const days = Math.max(1, rentalDays);
    let addonsTotal = 0;
    const preparedAddons = addonRows.map((addon) => {
      const total = this.roundMoney(addon.pricePerDay * days);
      addonsTotal += total;
      return {
        addonId: addon.id,
        addonCode: addon.code,
        addonName: addon.name,
        pricePerDay: addon.pricePerDay,
        days,
        total,
      };
    });

    return {
      preparedAddons,
      addonsTotal: this.roundMoney(addonsTotal),
    };
  }

  private async assertNoBookingConflicts(
    items: CreateOrderDto['items'],
    carIds: number[],
    executor: Pick<DrizzleDB, 'select'>,
  ): Promise<void> {
    const parsedRequests: { carId: number; start: Date; end: Date }[] = [];

    for (const reqItem of items) {
      const reqStart = parseRentalDate(reqItem.pickup_date);
      const reqEnd = parseRentalDate(reqItem.dropoff_date);
      if (!reqStart || !reqEnd) {
        continue;
      }
      if (reqEnd.getTime() < reqStart.getTime()) {
        throw new BadRequestException(t('ORDER_DROPOFF_BEFORE_PICKUP'));
      }

      // Guard against overlapping ranges for the same car within the same request
      const selfOverlap = parsedRequests.some(
        (prev) => prev.carId === reqItem.id && rangesOverlap(reqStart, reqEnd, prev.start, prev.end),
      );
      if (selfOverlap) {
        throw new ConflictException(t('ORDER_CAR_ALREADY_BOOKED'));
      }

      parsedRequests.push({ carId: reqItem.id, start: reqStart, end: reqEnd });
    }

    if (parsedRequests.length === 0) {
      return;
    }

    const existingBookings = await executor
      .select({
        carId: orderItems.carId,
        pickupDate: orderItems.pickupDate,
        dropoffDate: orderItems.dropoffDate,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(
        and(
          inArray(orderItems.carId, carIds),
          inArray(orders.status, ['open', 'pending', 'paid']),
        ),
      );

    for (const req of parsedRequests) {
      const conflict = existingBookings.some((booking) => {
        if (booking.carId !== req.carId) {
          return false;
        }
        const bStart = parseRentalDate(booking.pickupDate);
        const bEnd = parseRentalDate(booking.dropoffDate) ?? bStart;
        if (!bStart || !bEnd) {
          return false;
        }
        const normalizedEnd = bEnd.getTime() < bStart.getTime() ? bStart : bEnd;
        return rangesOverlap(req.start, req.end, bStart, normalizedEnd);
      });

      if (conflict) {
        throw new ConflictException(t('ORDER_CAR_ALREADY_BOOKED'));
      }
    }
  }

  private async notifySafe(input: {
    userId: string;
    type: string;
    title: string;
    message: string;
    link?: string;
  }) {
    if (!this.notificationsService) {
      return;
    }
    await this.notificationsService.create(input).catch(() => undefined);
  }

  private async findOrderByReference(userId: string, orderReference: string) {
    const isInt4 = /^\d+$/.test(orderReference) && Number(orderReference) > 0 && Number(orderReference) <= 2_147_483_647;
    const matchCondition = isInt4
      ? or(eq(orders.paymentOrderId, orderReference), eq(orders.id, Number(orderReference)))
      : eq(orders.paymentOrderId, orderReference);

    const [order] = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.userId, userId), matchCondition))
      .limit(1);

    if (!order) {
      throw new NotFoundException(t('ORDER_NOT_FOUND', { id: orderReference }));
    }

    return order;
  }

  private async validateCoupon(
    rawCode: string,
    executor: Pick<DrizzleDB, 'select'> = this.db,
    subtotal?: number,
  ): Promise<Coupon> {
    const code = rawCode.trim().toUpperCase();
    const [coupon] = await executor
      .select()
      .from(coupons)
      .where(eq(coupons.code, code))
      .limit(1);

    const now = new Date();
    if (
      !coupon ||
      !coupon.isActive ||
      coupon.quantity <= 0 ||
      (coupon.expiresAt && coupon.expiresAt <= now)
    ) {
      throw new BadRequestException({
        error_id: 'COUPON-0404',
        title: 'Invalid coupon',
        message: t('COUPON_INVALID_OR_EXPIRED'),
      });
    }

    if (subtotal !== undefined && coupon.minOrderAmount > 0 && subtotal < coupon.minOrderAmount) {
      throw new BadRequestException({
        error_id: 'COUPON-0404',
        title: 'Invalid coupon',
        message: t('COUPON_MIN_ORDER_NOT_MET', { amount: coupon.minOrderAmount }),
      });
    }

    return coupon;
  }

  private computeCouponDiscount(subtotal: number, coupon: Coupon): number {
    let discount =
      coupon.type === 'percent'
        ? (subtotal * coupon.amount) / 100
        : Math.min(subtotal, coupon.amount);

    if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined && coupon.maxDiscount > 0) {
      discount = Math.min(discount, coupon.maxDiscount);
    }

    return this.roundMoney(Math.min(subtotal, Math.max(0, discount)));
  }

  private calculateRentalDays(pickupDate?: string, dropoffDate?: string): number {
    if (!pickupDate || !dropoffDate) {
      return 1;
    }

    const start = this.parseDate(pickupDate);
    const end = this.parseDate(dropoffDate);
    if (!start || !end) {
      return 1;
    }

    const diffMs = end.getTime() - start.getTime();
    if (diffMs <= 0) {
      return 1;
    }

    return Math.max(1, Math.ceil(diffMs / 86_400_000));
  }

  private parseDate(raw: string): Date | null {
    const trimmed = raw.trim();
    const mmddyyyy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (mmddyyyy) {
      const month = Number(mmddyyyy[1]);
      const day = Number(mmddyyyy[2]);
      const year = Number(mmddyyyy[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      return Number.isNaN(date.getTime()) ? null : date;
    }

    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private generateOrderCode(): string {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    return `ORD-${y}${m}${d}-${suffix}`;
  }
}
