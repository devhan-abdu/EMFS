import {
  pgEnum,
  pgTable,
  uuid,
  timestamp,
  text,
  integer,
  bigint,
  unique,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { batchDailyTasks } from './daily-tasks';

export const TELEGRAM_TASK_DELIVERY_STATUSES = [
  'pending',
  'sending',
  'sent',
  'failed',
  'cancelled',
] as const;

export type TelegramTaskDeliveryStatus =
  (typeof TELEGRAM_TASK_DELIVERY_STATUSES)[number];

export const telegramTaskDeliveryStatusEnum = pgEnum(
  'telegram_task_delivery_status',
  TELEGRAM_TASK_DELIVERY_STATUSES,
);

export const telegramTaskDeliveries = pgTable(
  'telegram_task_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => batchDailyTasks.id, { onDelete: 'cascade' }),
    status: telegramTaskDeliveryStatusEnum('status')
      .notNull()
      .default('pending'),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    nextAttemptAt: timestamp('next_attempt_at', {
      withTimezone: true,
    }).notNull(),
    timeZone: text('time_zone').notNull(),
    attemptCount: integer('attempt_count').notNull().default(0),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
    telegramChatId: bigint('telegram_chat_id', { mode: 'bigint' }),
    telegramMessageId: integer('telegram_message_id'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('telegram_task_deliveries_task_unique').on(table.taskId),
    index('telegram_task_deliveries_due_idx').on(
      table.status,
      table.scheduledAt,
      table.nextAttemptAt,
    ),
    check(
      'telegram_task_deliveries_attempt_count_check',
      sql`${table.attemptCount} >= 0`,
    ),
    check(
      'telegram_task_deliveries_lease_check',
      sql`(${table.status} = 'sending') = (${table.leaseExpiresAt} IS NOT NULL)`,
    ),
    check(
      'telegram_task_deliveries_sent_check',
      sql`(${table.status} = 'sent') = (${table.sentAt} IS NOT NULL AND ${table.telegramChatId} IS NOT NULL AND ${table.telegramMessageId} IS NOT NULL)`,
    ),
  ],
);

export type TelegramTaskDelivery = typeof telegramTaskDeliveries.$inferSelect;
export type NewTelegramTaskDelivery =
  typeof telegramTaskDeliveries.$inferInsert;
