CREATE TYPE "public"."sos_issue_type" AS ENUM('flat_tire', 'dead_battery', 'accident', 'engine_failure', 'out_of_fuel', 'other');--> statement-breakpoint
CREATE TYPE "public"."sos_status" AS ENUM('open', 'dispatched', 'resolved');--> statement-breakpoint
CREATE TABLE "sos_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"user_id" uuid NOT NULL,
	"car_id" integer NOT NULL,
	"issue_type" "sos_issue_type" NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"address" text,
	"phone_number" varchar(30) NOT NULL,
	"photo_url" text,
	"status" "sos_status" DEFAULT 'open' NOT NULL,
	"admin_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sos_requests" ADD CONSTRAINT "sos_requests_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sos_requests" ADD CONSTRAINT "sos_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sos_requests" ADD CONSTRAINT "sos_requests_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sos_requests_order_id_idx" ON "sos_requests" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "sos_requests_user_id_idx" ON "sos_requests" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sos_requests_status_idx" ON "sos_requests" USING btree ("status");