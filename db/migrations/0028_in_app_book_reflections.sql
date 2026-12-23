CREATE TYPE "public"."book_reflection_source" AS ENUM('telegram_import', 'in_app');--> statement-breakpoint
DROP INDEX "book_reflections_telegram_source_unique_idx";--> statement-breakpoint
ALTER TABLE "book_reflections" ALTER COLUMN "visibility" SET DEFAULT 'private';--> statement-breakpoint
ALTER TABLE "book_reflections" ALTER COLUMN "telegram_chat_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "book_reflections" ALTER COLUMN "telegram_message_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD COLUMN "source" "book_reflection_source" DEFAULT 'telegram_import' NOT NULL;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD COLUMN "title" text;--> statement-breakpoint
CREATE UNIQUE INDEX "book_reflections_telegram_source_unique_idx" ON "book_reflections" USING btree ("telegram_chat_id","telegram_message_id") WHERE "book_reflections"."telegram_chat_id" IS NOT NULL AND "book_reflections"."telegram_message_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_telegram_source_check" CHECK (("book_reflections"."source" = 'telegram_import' AND "book_reflections"."telegram_chat_id" IS NOT NULL AND "book_reflections"."telegram_message_id" IS NOT NULL) OR ("book_reflections"."source" = 'in_app' AND "book_reflections"."telegram_chat_id" IS NULL AND "book_reflections"."telegram_message_id" IS NULL));--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_in_app_title_check" CHECK ("book_reflections"."source" <> 'in_app' OR ("book_reflections"."title" IS NOT NULL AND btrim("book_reflections"."title") <> ''));--> statement-breakpoint
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_in_app_attendance_null_check" CHECK ("book_reflections"."source" <> 'in_app' OR "book_reflections"."attendance_number" IS NULL);--> statement-breakpoint
-- Added NOT VALID so historical rows are never silently rejected or modified during migration.
-- Validate in an authorized DB environment after inspecting any visibility = 'private' rows:
--   SELECT visibility, count(*) FROM book_reflections GROUP BY visibility;
--   ALTER TABLE "book_reflections" VALIDATE CONSTRAINT "book_reflections_telegram_import_public_check";
ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_telegram_import_public_check" CHECK ("book_reflections"."source" <> 'telegram_import' OR "book_reflections"."visibility" = 'public') NOT VALID;