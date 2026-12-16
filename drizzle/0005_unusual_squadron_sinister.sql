CREATE TYPE "public"."kyc_status" AS ENUM('none', 'pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "addons" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price_per_day" double precision NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "addons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "order_addons" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"addon_id" integer NOT NULL,
	"addon_code" varchar(64) NOT NULL,
	"addon_name" varchar(120) NOT NULL,
	"price_per_day" double precision NOT NULL,
	"days" integer DEFAULT 1 NOT NULL,
	"total" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "license_number" varchar(64);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "license_image_url" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kyc_status" "kyc_status" DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "kyc_note" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "addons_total" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_addons" ADD CONSTRAINT "order_addons_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_addons" ADD CONSTRAINT "order_addons_addon_id_addons_id_fk" FOREIGN KEY ("addon_id") REFERENCES "public"."addons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_addons_order_id_idx" ON "order_addons" USING btree ("order_id");