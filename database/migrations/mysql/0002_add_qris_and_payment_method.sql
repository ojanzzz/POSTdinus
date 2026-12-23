ALTER TABLE `penjualan` ADD `payment_method` varchar(20) DEFAULT 'cash' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_enabled` boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_payload` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_merchant_name` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `qris_mode` varchar(20) DEFAULT 'dynamic';