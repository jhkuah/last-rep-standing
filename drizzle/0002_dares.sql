ALTER TABLE "fights" ADD COLUMN "dare" jsonb;--> statement-breakpoint
ALTER TABLE "fights" ADD COLUMN "dare_swapped" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fights" ADD COLUMN "dare_done_at" timestamp with time zone;