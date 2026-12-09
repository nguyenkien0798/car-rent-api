CREATE TABLE "car_favorites" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"car_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "car_favorites" ADD CONSTRAINT "car_favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "car_favorites" ADD CONSTRAINT "car_favorites_car_id_cars_id_fk" FOREIGN KEY ("car_id") REFERENCES "public"."cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "car_favorites_user_car_uidx" ON "car_favorites" USING btree ("user_id","car_id");--> statement-breakpoint
CREATE INDEX "car_favorites_user_id_idx" ON "car_favorites" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "car_favorites_car_id_idx" ON "car_favorites" USING btree ("car_id");