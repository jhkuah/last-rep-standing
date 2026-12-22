ALTER TABLE "loot" ADD COLUMN "buddy" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loot" DROP CONSTRAINT "loot_lifter_id_week_start_pk";--> statement-breakpoint
ALTER TABLE "loot" ADD CONSTRAINT "loot_lifter_id_week_start_buddy_pk" PRIMARY KEY("lifter_id","week_start","buddy");
