CREATE TYPE "public"."book_reflection_visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TABLE "book_reflections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"pace_group_id" uuid NOT NULL,
	"book_id" uuid NOT NULL,
	"visibility" "book_reflection_visibility" DEFAULT 'public' NOT NULL,
	"content" text NOT NULL,
	"attendance_number" integer,
	"telegram_chat_id" text NOT NULL,
	"telegram_message_id" bigint NOT NULL,
	"posted_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "book_reflections_attendance_number_check" CHECK ("book_reflections"."attendance_number" IS NULL OR "book_reflections"."attendance_number" > 0)
);
--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD COLUMN "amharic_start_page" integer;--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD COLUMN "amharic_end_page" integer;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_batch_id_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_pace_group_id_pace_groups_id_fk" FOREIGN KEY ("pace_group_id") REFERENCES "public"."pace_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "book_reflections_telegram_source_unique_idx" ON "book_reflections" USING btree ("telegram_chat_id","telegram_message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "book_reflections_attendance_unique_idx" ON "book_reflections" USING btree ("profile_id","pace_group_id","book_id","attendance_number") WHERE "book_reflections"."attendance_number" IS NOT NULL AND "book_reflections"."visibility" = 'public';--> statement-breakpoint
CREATE INDEX "book_reflections_batch_group_book_idx" ON "book_reflections" USING btree ("batch_id","pace_group_id","book_id");--> statement-breakpoint
CREATE INDEX "book_reflections_profile_posted_at_idx" ON "book_reflections" USING btree ("profile_id","posted_at");--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD CONSTRAINT "curriculum_steps_amharic_page_bounds_pair_check" CHECK (("curriculum_steps"."amharic_start_page" IS NULL) = ("curriculum_steps"."amharic_end_page" IS NULL));--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD CONSTRAINT "curriculum_steps_amharic_start_page_check" CHECK ("curriculum_steps"."amharic_start_page" IS NULL OR "curriculum_steps"."amharic_start_page" > 0);--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD CONSTRAINT "curriculum_steps_amharic_page_range_check" CHECK ("curriculum_steps"."amharic_start_page" IS NULL OR "curriculum_steps"."amharic_end_page" >= "curriculum_steps"."amharic_start_page");