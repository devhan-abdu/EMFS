ALTER TABLE "batches" ADD COLUMN "reading_days" integer[];--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "attendance_day" integer;--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "attendance_time" text DEFAULT '20:00' NOT NULL;--> statement-breakpoint
UPDATE "batches" SET "reading_days" = ARRAY[1,2,3,4,5] WHERE "reading_days" IS NULL;--> statement-breakpoint
UPDATE "batches" SET "attendance_day" = 6 WHERE "attendance_day" IS NULL;--> statement-breakpoint
ALTER TABLE "batches" ALTER COLUMN "reading_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "batches" ALTER COLUMN "attendance_day" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pace_groups" ADD COLUMN "reading_days" integer[];--> statement-breakpoint
ALTER TABLE "pace_groups" ADD COLUMN "attendance_day" integer;--> statement-breakpoint
ALTER TABLE "pace_groups" ADD COLUMN "attendance_time" text DEFAULT '20:00' NOT NULL;--> statement-breakpoint
UPDATE "pace_groups" AS pg
SET
  "reading_days" = COALESCE(b."reading_days", ARRAY[1,2,3,4,5]),
  "attendance_day" = COALESCE(b."attendance_day", 6),
  "attendance_time" = COALESCE(b."attendance_time", '20:00')
FROM "batches" AS b
WHERE pg."batch_id" = b."id"
  AND (pg."reading_days" IS NULL OR pg."attendance_day" IS NULL);--> statement-breakpoint
UPDATE "pace_groups" SET "reading_days" = ARRAY[1,2,3,4,5] WHERE "reading_days" IS NULL;--> statement-breakpoint
UPDATE "pace_groups" SET "attendance_day" = 6 WHERE "attendance_day" IS NULL;--> statement-breakpoint
ALTER TABLE "pace_groups" ALTER COLUMN "reading_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pace_groups" ALTER COLUMN "attendance_day" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "batches" DROP COLUMN "reading_days_per_week";
