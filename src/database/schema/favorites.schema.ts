import { index, integer, pgTable, serial, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { cars } from './cars.schema.js';
import { users } from './users.schema.js';

export const carFavorites = pgTable(
  'car_favorites',
  {
    id: serial('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    carId: integer('car_id')
      .notNull()
      .references(() => cars.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('car_favorites_user_car_uidx').on(table.userId, table.carId),
    index('car_favorites_user_id_idx').on(table.userId),
    index('car_favorites_car_id_idx').on(table.carId),
  ],
);

export type CarFavorite = typeof carFavorites.$inferSelect;
export type NewCarFavorite = typeof carFavorites.$inferInsert;
