import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { books } from './books';
import { paceGroups } from './pace-groups';
import { profiles } from './users';

export const attendanceWeekStatus = pgEnum('attendance_week_status', [
  'sending',
  'published',
  'failed',
]);

/** One attendance week: one pace group, one book, attendance #N. */
export const attendanceWeeks = pgTable(
  'attendance_weeks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    paceGroupId: uuid('pace_group_id')
      .notNull()
      .references(() => paceGroups.id, { onDelete: 'cascade' }),
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'restrict' }),
    attendanceNumber: integer('attendance_number').notNull(),
    attendanceDate: date('attendance_date').notNull(),
    status: attendanceWeekStatus('status').notNull().default('sending'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    closesAt: timestamp('closes_at', { withTimezone: true }),
    telegramChatId: text('telegram_chat_id'),
    telegramMessageId: bigint('telegram_message_id', { mode: 'number' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('attendance_weeks_group_book_number_uq').on(
      t.paceGroupId,
      t.bookId,
      t.attendanceNumber,
    ),
    unique('attendance_weeks_group_date_uq').on(
      t.paceGroupId,
      t.attendanceDate,
    ),
    unique('attendance_weeks_id_group_book_uq').on(
      t.id,
      t.paceGroupId,
      t.bookId,
    ),
    index('attendance_weeks_book_idx').on(t.bookId),
    check('attendance_weeks_number_positive', sql`${t.attendanceNumber} > 0`),
    check(
      'attendance_weeks_published_has_time',
      sql`${t.status} <> 'published' or ${t.publishedAt} is not null`,
    ),
  ],
);

/** Lets one member submit after the week is closed. */
export const attendanceLatePermissions = pgTable(
  'attendance_late_permissions',
  {
    weekId: uuid('week_id')
      .notNull()
      .references(() => attendanceWeeks.id, { onDelete: 'cascade' }),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    grantedBy: uuid('granted_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    grantedAt: timestamp('granted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.weekId, t.profileId] }),
    index('attendance_late_permissions_profile_idx').on(t.profileId),
  ],
);

export type AttendanceWeek = typeof attendanceWeeks.$inferSelect;
export type NewAttendanceWeek = typeof attendanceWeeks.$inferInsert;
export type AttendanceWeekStatus = AttendanceWeek['status'];

export type AttendanceLatePermission =
  typeof attendanceLatePermissions.$inferSelect;
export type NewAttendanceLatePermission =
  typeof attendanceLatePermissions.$inferInsert;
