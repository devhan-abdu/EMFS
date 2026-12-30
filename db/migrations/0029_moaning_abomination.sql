DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'book_reflections'
      AND column_name = 'week_id'
  ) THEN
    CREATE TYPE "public"."attendance_week_status" AS ENUM('sending', 'published', 'failed');

    CREATE TABLE "attendance_late_permissions" (
      "week_id" uuid NOT NULL,
      "profile_id" uuid NOT NULL,
      "granted_by" uuid,
      "granted_at" timestamp with time zone DEFAULT now() NOT NULL,
      "expires_at" timestamp with time zone,
      CONSTRAINT "attendance_late_permissions_week_id_profile_id_pk" PRIMARY KEY("week_id","profile_id")
    );

    CREATE TABLE "attendance_weeks" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "pace_group_id" uuid NOT NULL,
      "book_id" uuid NOT NULL,
      "attendance_number" integer NOT NULL,
      "attendance_date" date NOT NULL,
      "status" "attendance_week_status" DEFAULT 'sending' NOT NULL,
      "published_at" timestamp with time zone,
      "closes_at" timestamp with time zone,
      "telegram_chat_id" text,
      "telegram_message_id" bigint,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
      CONSTRAINT "attendance_weeks_group_book_number_uq" UNIQUE("pace_group_id","book_id","attendance_number"),
      CONSTRAINT "attendance_weeks_group_date_uq" UNIQUE("pace_group_id","attendance_date"),
      CONSTRAINT "attendance_weeks_id_group_book_uq" UNIQUE("id","pace_group_id","book_id"),
      CONSTRAINT "attendance_weeks_number_positive" CHECK ("attendance_weeks"."attendance_number" > 0),
      CONSTRAINT "attendance_weeks_published_has_time" CHECK ("attendance_weeks"."status" <> 'published' or "attendance_weeks"."published_at" is not null)
    );

    ALTER TABLE "book_reflections" DROP CONSTRAINT "book_reflections_attendance_number_check";
    ALTER TABLE "book_reflections" DROP CONSTRAINT "book_reflections_batch_id_batches_id_fk";
    DROP INDEX "book_reflections_attendance_unique_idx";
    DROP INDEX "book_reflections_batch_group_book_idx";

    ALTER TABLE "book_reflections" ALTER COLUMN "posted_at" SET DATA TYPE timestamp with time zone;
    ALTER TABLE "book_reflections" ALTER COLUMN "created_at" SET DATA TYPE timestamp with time zone;
    ALTER TABLE "book_reflections" ALTER COLUMN "created_at" SET DEFAULT now();
    ALTER TABLE "book_reflections" ALTER COLUMN "updated_at" SET DATA TYPE timestamp with time zone;
    ALTER TABLE "book_reflections" ALTER COLUMN "updated_at" SET DEFAULT now();
    ALTER TABLE "book_reflections" ADD COLUMN "week_id" uuid;

    ALTER TABLE "attendance_late_permissions" ADD CONSTRAINT "attendance_late_permissions_week_id_attendance_weeks_id_fk" FOREIGN KEY ("week_id") REFERENCES "public"."attendance_weeks"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "attendance_late_permissions" ADD CONSTRAINT "attendance_late_permissions_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "attendance_late_permissions" ADD CONSTRAINT "attendance_late_permissions_granted_by_profiles_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;
    ALTER TABLE "attendance_weeks" ADD CONSTRAINT "attendance_weeks_pace_group_id_pace_groups_id_fk" FOREIGN KEY ("pace_group_id") REFERENCES "public"."pace_groups"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "attendance_weeks" ADD CONSTRAINT "attendance_weeks_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE restrict ON UPDATE no action;

    CREATE INDEX "attendance_late_permissions_profile_idx" ON "attendance_late_permissions" USING btree ("profile_id");
    CREATE INDEX "attendance_weeks_book_idx" ON "attendance_weeks" USING btree ("book_id");

    ALTER TABLE "book_reflections" ADD CONSTRAINT "book_reflections_week_fk" FOREIGN KEY ("week_id","pace_group_id","book_id") REFERENCES "public"."attendance_weeks"("id","pace_group_id","book_id") ON DELETE no action ON UPDATE no action;
    CREATE UNIQUE INDEX "book_reflections_week_profile_unique_idx" ON "book_reflections" USING btree ("week_id","profile_id") WHERE "book_reflections"."week_id" IS NOT NULL AND "book_reflections"."visibility" = 'public';
    CREATE INDEX "book_reflections_week_profile_idx" ON "book_reflections" USING btree ("week_id","profile_id");
    CREATE INDEX "book_reflections_batch_group_book_idx" ON "book_reflections" USING btree ("pace_group_id","book_id");

    ALTER TABLE "book_reflections" DROP COLUMN "batch_id";
    ALTER TABLE "book_reflections" DROP COLUMN "attendance_number";
  END IF;
END
$$;
