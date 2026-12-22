CREATE TABLE "fights" (
	"lifter_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"setup" jsonb NOT NULL,
	"recovery" boolean DEFAULT false NOT NULL,
	"swapped" boolean DEFAULT false NOT NULL,
	"replayed" boolean DEFAULT false NOT NULL,
	"won_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"result" jsonb,
	CONSTRAINT "fights_lifter_id_week_start_pk" PRIMARY KEY("lifter_id","week_start")
);
--> statement-breakpoint
CREATE TABLE "lifters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"hevy_user_id" text NOT NULL,
	"username" text NOT NULL,
	"access_token" text NOT NULL,
	"refresh_token" text NOT NULL,
	"token_expires_at" timestamp with time zone NOT NULL,
	"time_zone" text NOT NULL,
	"unit" text DEFAULT 'kg' NOT NULL,
	"excluded" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fighter" jsonb,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"synced_at" timestamp with time zone,
	"sync_due_at" timestamp with time zone,
	"sync_failed_at" timestamp with time zone,
	"reconnect_since" timestamp with time zone,
	CONSTRAINT "lifters_hevy_user_id" UNIQUE("hevy_user_id")
);
--> statement-breakpoint
CREATE TABLE "loot" (
	"lifter_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"boss_id" text NOT NULL,
	"slot" text NOT NULL,
	"part" text NOT NULL,
	"print" text,
	"colours" jsonb NOT NULL,
	"worn" boolean DEFAULT false NOT NULL,
	CONSTRAINT "loot_lifter_id_week_start_pk" PRIMARY KEY("lifter_id","week_start")
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"id" text NOT NULL,
	"lifter_id" uuid,
	"muscle_group" text NOT NULL,
	"kind" text NOT NULL,
	CONSTRAINT "templates_id_lifter" UNIQUE NULLS NOT DISTINCT("id","lifter_id")
);
--> statement-breakpoint
CREATE TABLE "workouts" (
	"lifter_id" uuid NOT NULL,
	"hevy_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "workouts_lifter_id_hevy_id_pk" PRIMARY KEY("lifter_id","hevy_id")
);
--> statement-breakpoint
ALTER TABLE "fights" ADD CONSTRAINT "fights_lifter_id_lifters_id_fk" FOREIGN KEY ("lifter_id") REFERENCES "public"."lifters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loot" ADD CONSTRAINT "loot_lifter_id_lifters_id_fk" FOREIGN KEY ("lifter_id") REFERENCES "public"."lifters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_lifter_id_lifters_id_fk" FOREIGN KEY ("lifter_id") REFERENCES "public"."lifters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_lifter_id_lifters_id_fk" FOREIGN KEY ("lifter_id") REFERENCES "public"."lifters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lifters_sync_due_at_index" ON "lifters" USING btree ("sync_due_at");--> statement-breakpoint
CREATE UNIQUE INDEX "loot_worn" ON "loot" USING btree ("lifter_id","slot") WHERE worn;--> statement-breakpoint
CREATE INDEX "templates_lifter_id_index" ON "templates" USING btree ("lifter_id");