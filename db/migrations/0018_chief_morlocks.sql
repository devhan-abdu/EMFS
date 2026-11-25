ALTER TABLE "profiles" ALTER COLUMN "auth_user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ALTER COLUMN "telegram_username" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "telegram_user_id" bigint;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "telegram_dm_allowed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "telegram_linked_at" timestamp;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "preferred_pace_group_id" uuid;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "requested_pages_per_day" integer;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_preferred_pace_group_id_pace_groups_id_fk" FOREIGN KEY ("preferred_pace_group_id") REFERENCES "public"."pace_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_preferred_pace_group_id_idx" ON "applications" USING btree ("preferred_pace_group_id");--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_telegram_user_id_unique" UNIQUE("telegram_user_id");