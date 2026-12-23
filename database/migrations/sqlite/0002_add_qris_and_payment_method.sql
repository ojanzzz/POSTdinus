ALTER TABLE `penjualan` ADD `payment_method` text DEFAULT 'cash' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_enabled` integer DEFAULT false;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_payload` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_merchant_name` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_mode` text DEFAULT 'dynamic';