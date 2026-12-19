CREATE TYPE "public"."pace_member_assignment_source" AS ENUM('manual', 'automatic');--> statement-breakpoint
CREATE TABLE "pace_member_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"pace_group_id" uuid NOT NULL,
	"pace_admin_profile_id" uuid NOT NULL,
	"assigned_by_profile_id" uuid,
	"source" "pace_member_assignment_source" NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"ended_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "pace_member_assignments" ADD CONSTRAINT "pace_member_assignments_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pace_member_assignments" ADD CONSTRAINT "pace_member_assignments_pace_group_id_pace_groups_id_fk" FOREIGN KEY ("pace_group_id") REFERENCES "public"."pace_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pace_member_assignments" ADD CONSTRAINT "pace_member_assignments_pace_admin_profile_id_profiles_id_fk" FOREIGN KEY ("pace_admin_profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pace_member_assignments" ADD CONSTRAINT "pace_member_assignments_assigned_by_profile_id_profiles_id_fk" FOREIGN KEY ("assigned_by_profile_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pace_member_assignments_active_member_group_unique" ON "pace_member_assignments" USING btree ("profile_id","pace_group_id") WHERE "pace_member_assignments"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX "pace_member_assignments_group_admin_active_idx" ON "pace_member_assignments" USING btree ("pace_group_id","pace_admin_profile_id") WHERE "pace_member_assignments"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX "pace_member_assignments_profile_group_history_idx" ON "pace_member_assignments" USING btree ("profile_id","pace_group_id","started_at");
