ALTER TABLE "penjualan" ADD COLUMN "payment_method" text DEFAULT 'cash' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "qris_enabled" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "qris_payload" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "qris_merchant_name" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "qris_mode" text DEFAULT 'dynamic';