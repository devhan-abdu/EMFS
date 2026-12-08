WITH grouped_assignments AS (
	SELECT
		"profile_id",
		"pace_group_id",
		(array_agg("id" ORDER BY "created_at", "id"))[1] AS "keeper_id",
		(array_agg("assigned_by" ORDER BY "created_at", "id"))[1] AS "assigned_by",
		MIN("created_at") AS "created_at",
		MAX("updated_at") AS "updated_at"
	FROM "pace_admin_assignments"
	GROUP BY "profile_id", "pace_group_id"
),
distinct_notes AS (
	SELECT
		"profile_id",
		"pace_group_id",
		"notes",
		MIN("created_at") AS "first_created_at"
	FROM "pace_admin_assignments"
	WHERE NULLIF(BTRIM("notes"), '') IS NOT NULL
	GROUP BY "profile_id", "pace_group_id", "notes"
),
merged_notes AS (
	SELECT
		"profile_id",
		"pace_group_id",
		string_agg("notes", E'\n' ORDER BY "first_created_at", "notes") AS "notes"
	FROM distinct_notes
	GROUP BY "profile_id", "pace_group_id"
)
UPDATE "pace_admin_assignments" AS "target"
SET
	"assigned_by" = grouped."assigned_by",
	"notes" = merged_notes."notes",
	"created_at" = grouped."created_at",
	"updated_at" = grouped."updated_at"
FROM grouped_assignments AS grouped
LEFT JOIN merged_notes
	ON merged_notes."profile_id" = grouped."profile_id"
	AND merged_notes."pace_group_id" = grouped."pace_group_id"
WHERE "target"."id" = grouped."keeper_id";
--> statement-breakpoint
WITH ranked_assignments AS (
	SELECT
		"id",
		row_number() OVER (
			PARTITION BY "profile_id", "pace_group_id"
			ORDER BY "created_at", "id"
		) AS "row_number"
	FROM "pace_admin_assignments"
)
DELETE FROM "pace_admin_assignments" AS "target"
USING ranked_assignments
WHERE "target"."id" = ranked_assignments."id"
	AND ranked_assignments."row_number" > 1;
--> statement-breakpoint
ALTER TABLE "pace_admin_assignments" DROP CONSTRAINT "pace_admin_profile_group_duty_unique";--> statement-breakpoint
ALTER TABLE "pace_admin_assignments" DROP CONSTRAINT "pace_admin_assignments_assigned_book_id_books_id_fk";
--> statement-breakpoint
DROP INDEX "pace_admin_assignments_assigned_book_id_idx";--> statement-breakpoint
ALTER TABLE "pace_admin_assignments" DROP COLUMN "duty";--> statement-breakpoint
ALTER TABLE "pace_admin_assignments" DROP COLUMN "assigned_book_id";--> statement-breakpoint
ALTER TABLE "pace_admin_assignments" ADD CONSTRAINT "pace_admin_profile_group_unique" UNIQUE("profile_id","pace_group_id");--> statement-breakpoint
DROP TYPE "public"."pace_admin_duty";