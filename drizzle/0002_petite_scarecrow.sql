ALTER TABLE "cars" ADD COLUMN "brand" varchar(100) DEFAULT 'Other' NOT NULL;--> statement-breakpoint
CREATE INDEX "cars_brand_idx" ON "cars" USING btree ("brand");