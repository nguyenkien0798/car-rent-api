import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const locations = pgTable('locations', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  nameVi: varchar('name_vi', { length: 120 }).notNull(),
  address: text('address').default('').notNull(),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const carTypes = pgTable('car_types', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 80 }).notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const cars = pgTable(
  'cars',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 150 }).notNull(),
    brand: varchar('brand', { length: 100 }).default('Other').notNull(),
    description: text('description').notNull(),
    thumbnailUrl: text('thumbnail_url').notNull(),
    steering: varchar('steering', { length: 50 }).notNull(),
    gasoline: integer('gasoline').notNull(),
    capacity: integer('capacity').notNull(),
    price: doublePrecision('price').notNull(),
    salePrice: doublePrecision('sale_price').default(0).notNull(),
    avgRating: doublePrecision('avg_rating').default(0).notNull(),
    carTypeId: integer('car_type_id')
      .notNull()
      .references(() => carTypes.id, { onDelete: 'restrict' }),
    locationId: integer('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),
    isPopular: boolean('is_popular').default(false).notNull(),
    isRecommended: boolean('is_recommended').default(false).notNull(),
    isAvailable: boolean('is_available').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index('cars_brand_idx').on(table.brand),
    index('cars_car_type_id_idx').on(table.carTypeId),
    index('cars_location_id_idx').on(table.locationId),
    index('cars_capacity_idx').on(table.capacity),
  ],
);

export const carImages = pgTable(
  'car_images',
  {
    id: serial('id').primaryKey(),
    carId: integer('car_id')
      .notNull()
      .references(() => cars.id, { onDelete: 'cascade' }),
    imageUrl: text('image_url').notNull(),
    title: varchar('title', { length: 200 }).default('').notNull(),
    content: text('content').default('').notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
  },
  (table) => [index('car_images_car_id_idx').on(table.carId)],
);

export type Location = typeof locations.$inferSelect;
export type CarType = typeof carTypes.$inferSelect;
export type Car = typeof cars.$inferSelect;
export type CarImage = typeof carImages.$inferSelect;
