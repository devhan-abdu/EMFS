CREATE TYPE "public"."telegram_task_delivery_status" AS ENUM('pending', 'sending', 'sent', 'failed', 'cancelled');--> statement-breakpoint
CREATE TABLE "telegram_task_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"status" "telegram_task_delivery_status" DEFAULT 'pending' NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"next_attempt_at" timestamp with time zone NOT NULL,
	"time_zone" text NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"lease_expires_at" timestamp with time zone,
	"telegram_chat_id" bigint,
	"telegram_message_id" integer,
	"sent_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "telegram_task_deliveries_task_unique" UNIQUE("task_id"),
	CONSTRAINT "telegram_task_deliveries_attempt_count_check" CHECK ("telegram_task_deliveries"."attempt_count" >= 0),
	CONSTRAINT "telegram_task_deliveries_lease_check" CHECK (("telegram_task_deliveries"."status" = 'sending') = ("telegram_task_deliveries"."lease_expires_at" IS NOT NULL)),
	CONSTRAINT "telegram_task_deliveries_sent_check" CHECK (("telegram_task_deliveries"."status" = 'sent') = ("telegram_task_deliveries"."sent_at" IS NOT NULL AND "telegram_task_deliveries"."telegram_chat_id" IS NOT NULL AND "telegram_task_deliveries"."telegram_message_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "telegram_task_deliveries" ADD CONSTRAINT "telegram_task_deliveries_task_id_batch_daily_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."batch_daily_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "telegram_task_deliveries_due_idx" ON "telegram_task_deliveries" USING btree ("status","scheduled_at","next_attempt_at");