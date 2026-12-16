import {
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
import { cars } from './cars.schema.js';
import { orders } from './orders.schema.js';
import { users } from './users.schema.js';

export const sosIssueTypeEnum = pgEnum('sos_issue_type', [
  'flat_tire',
  'dead_battery',
  'accident',
  'engine_failure',
  'out_of_fuel',
  'other',
]);

export const sosStatusEnum = pgEnum('sos_status', ['open', 'dispatched', 'resolved']);

export const sosRequests = pgTable(
  'sos_requests',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    carId: integer('car_id')
      .notNull()
      .references(() => cars.id, { onDelete: 'restrict' }),
    issueType: sosIssueTypeEnum('issue_type').notNull(),
    description: text('description').default('').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    address: text('address'),
    phoneNumber: varchar('phone_number', { length: 30 }).notNull(),
    photoUrl: text('photo_url'),
    status: sosStatusEnum('status').default('open').notNull(),
    adminNote: text('admin_note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('sos_requests_order_id_idx').on(table.orderId),
    index('sos_requests_user_id_idx').on(table.userId),
    index('sos_requests_status_idx').on(table.status),
  ],
);

export type SosRequest = typeof sosRequests.$inferSelect;
export type SosIssueType = (typeof sosIssueTypeEnum.enumValues)[number];
export type SosStatus = (typeof sosStatusEnum.enumValues)[number];
