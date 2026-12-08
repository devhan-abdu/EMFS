-- One book per slot, and one `content` field per task (no editions).
-- Data-preserving: existing tasks keep their page range and caption, taken
-- from the English edition (or the oldest one if there is no English edition).

ALTER TABLE "curriculum_steps" ADD COLUMN "start_page" integer;--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD COLUMN "end_page" integer;--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD COLUMN "content" text;--> statement-breakpoint

UPDATE "curriculum_steps" AS s
SET
  "start_page" = e."start_page",
  "end_page" = e."end_page",
  "content" = replace(replace(replace(e."caption", '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
FROM (
  SELECT DISTINCT ON (ed."curriculum_step_id")
    ed."curriculum_step_id", ed."start_page", ed."end_page", ed."caption"
  FROM "curriculum_step_editions" ed
  JOIN "books" b ON b."id" = ed."book_id"
  ORDER BY ed."curriculum_step_id", (b."language" = 'en') DESC, ed."created_at"
) AS e
WHERE e."curriculum_step_id" = s."id";--> statement-breakpoint

-- Fails loudly if a step had no edition to copy from.
ALTER TABLE "curriculum_steps" ALTER COLUMN "start_page" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "curriculum_steps" ALTER COLUMN "end_page" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "curriculum_steps" ALTER COLUMN "content" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD CONSTRAINT "curriculum_steps_start_page_check" CHECK ("curriculum_steps"."start_page" > 0);--> statement-breakpoint
ALTER TABLE "curriculum_steps" ADD CONSTRAINT "curriculum_steps_page_range_check" CHECK ("curriculum_steps"."end_page" >= "curriculum_steps"."start_page");--> statement-breakpoint

DROP TABLE "curriculum_step_editions" CASCADE;--> statement-breakpoint

ALTER TABLE "books" DROP CONSTRAINT "books_paired_book_same_slot_fk";--> statement-breakpoint
ALTER TABLE "books" DROP COLUMN "paired_book_id";--> statement-breakpoint

-- Keep one book per slot: the English one, else the oldest.
CREATE TEMP TABLE "kept_books" AS
SELECT DISTINCT ON ("catalog_slot_id") "id", "catalog_slot_id"
FROM "books"
ORDER BY "catalog_slot_id", ("language" = 'en') DESC, "created_at";--> statement-breakpoint

UPDATE "member_slot_editions" AS m
SET "book_id" = k."id"
FROM "kept_books" k
WHERE k."catalog_slot_id" = m."catalog_slot_id" AND m."book_id" <> k."id";--> statement-breakpoint
DELETE FROM "edition_page_anchors" WHERE "edition_book_id" NOT IN (SELECT "id" FROM "kept_books");--> statement-breakpoint
DELETE FROM "books" WHERE "id" NOT IN (SELECT "id" FROM "kept_books");--> statement-breakpoint
DROP TABLE "kept_books";--> statement-breakpoint

ALTER TABLE "books" DROP CONSTRAINT "books_catalog_slot_language_unique";--> statement-breakpoint
DROP INDEX "books_catalog_slot_id_idx";--> statement-breakpoint
DROP INDEX "books_language_idx";--> statement-breakpoint
ALTER TABLE "books" DROP COLUMN "language";--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_catalog_slot_unique" UNIQUE("catalog_slot_id");
