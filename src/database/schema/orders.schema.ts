import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { cars, locations } from './cars.schema.js';
import { userRoleEnum, users } from './users.schema.js';

export const couponTypeEnum = pgEnum('coupon_type', ['percent', 'fixed']);
export const orderStatusEnum = pgEnum('order_status', ['open', 'pending', 'paid', 'cancelled']);
export const pointTransactionTypeEnum = pgEnum('point_transaction_type', ['earn', 'redeem']);

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 64 }).notNull().unique(),
  type: couponTypeEnum('type').default('percent').notNull(),
  amount: doublePrecision('amount').notNull(),
  minOrderAmount: doublePrecision('min_order_amount').default(0).notNull(),
  maxDiscount: doublePrecision('max_discount'),
  quantity: integer('quantity').default(0).notNull(),
  usedCount: integer('used_count').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const addons = pgTable('addons', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 64 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull(),
  description: text('description').default('').notNull(),
  pricePerDay: doublePrecision('price_per_day').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    code: varchar('code', { length: 64 }).notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    customerName: varchar('customer_name', { length: 150 }).notNull(),
    phoneNumber: varchar('phone_number', { length: 30 }).notNull(),
    address: text('address').notNull(),
    city: varchar('city', { length: 120 }).notNull(),
    paymentMethodId: integer('payment_method_id').notNull(),
    paymentMethodName: varchar('payment_method_name', { length: 80 }).notNull(),
    paymentOrderId: varchar('payment_order_id', { length: 120 }),
    couponCode: varchar('coupon_code', { length: 64 }),
    status: orderStatusEnum('status').default('open').notNull(),
    subtotal: doublePrecision('subtotal').notNull(),
    addonsTotal: doublePrecision('addons_total').default(0).notNull(),
    couponDiscount: doublePrecision('coupon_discount').default(0).notNull(),
    pointsUsed: integer('points_used').default(0).notNull(),
    pointsDiscount: doublePrecision('points_discount').default(0).notNull(),
    pointsEarned: integer('points_earned').default(0).notNull(),
    tax: doublePrecision('tax').default(0).notNull(),
    total: doublePrecision('total').notNull(),
    pickupReminded: boolean('pickup_reminded').default(false).notNull(),
    dropoffReminded: boolean('dropoff_reminded').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('orders_user_id_idx').on(table.userId),
    index('orders_payment_order_id_idx').on(table.paymentOrderId),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    carId: integer('car_id')
      .notNull()
      .references(() => cars.id, { onDelete: 'restrict' }),
    carName: varchar('car_name', { length: 150 }).notNull(),
    carThumbnail: text('car_thumbnail').notNull(),
    price: doublePrecision('price').notNull(),
    salePrice: doublePrecision('sale_price').default(0).notNull(),
    pickupLocationId: integer('pickup_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    pickupLocation: varchar('pickup_location', { length: 120 }).notNull(),
    pickupDate: varchar('pickup_date', { length: 30 }).notNull(),
    dropoffLocationId: integer('dropoff_location_id').references(() => locations.id, {
      onDelete: 'set null',
    }),
    dropoffLocation: varchar('dropoff_location', { length: 120 }).notNull(),
    dropoffDate: varchar('dropoff_date', { length: 30 }).notNull(),
  },
  (table) => [
    index('order_items_order_id_idx').on(table.orderId),
    index('order_items_car_id_idx').on(table.carId),
  ],
);

export const orderAddons = pgTable(
  'order_addons',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    addonId: integer('addon_id')
      .notNull()
      .references(() => addons.id, { onDelete: 'restrict' }),
    addonCode: varchar('addon_code', { length: 64 }).notNull(),
    addonName: varchar('addon_name', { length: 120 }).notNull(),
    pricePerDay: doublePrecision('price_per_day').notNull(),
    days: integer('days').default(1).notNull(),
    total: doublePrecision('total').notNull(),
  },
  (table) => [index('order_addons_order_id_idx').on(table.orderId)],
);

export const pointTransactions = pgTable(
  'point_transactions',
  {
    id: serial('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orderId: integer('order_id').references(() => orders.id, { onDelete: 'set null' }),
    points: integer('points').notNull(),
    type: pointTransactionTypeEnum('type').notNull(),
    description: text('description').default('').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('point_transactions_user_id_idx').on(table.userId),
    index('point_transactions_order_id_idx').on(table.orderId),
  ],
);

export const orderMessages = pgTable(
  'order_messages',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    senderRole: userRoleEnum('sender_role').notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('order_messages_order_id_idx').on(table.orderId)],
);

export type Coupon = typeof coupons.$inferSelect;
export type Addon = typeof addons.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderAddon = typeof orderAddons.$inferSelect;
export type PointTransaction = typeof pointTransactions.$inferSelect;
export type OrderMessage = typeof orderMessages.$inferSelect;
export type OrderStatus = (typeof orderStatusEnum.enumValues)[number];
