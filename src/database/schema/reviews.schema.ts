import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { cars } from './cars.schema.js';
import { users } from './users.schema.js';

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    carId: integer('car_id')
      .notNull()
      .references(() => cars.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    userName: varchar('user_name', { length: 150 }).notNull(),
    userJob: varchar('user_job', { length: 150 }).default('Customer').notNull(),
    avatarUrl: text('avatar_url').default('/images/avatar-default.png').notNull(),
    content: text('content').notNull(),
    rating: integer('rating').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('reviews_car_id_idx').on(table.carId)],
);

export type Review = typeof reviews.$inferSelect;
