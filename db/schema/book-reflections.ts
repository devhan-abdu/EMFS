import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { batches } from './batches';
import { books } from './books';
import { paceGroups } from './pace-groups';
import { profiles } from './users';

export const BOOK_REFLECTION_VISIBILITIES = ['public', 'private'] as const;
export const BOOK_REFLECTION_SOURCES = ['telegram_import', 'in_app'] as const;

export type BookReflectionVisibility =
  (typeof BOOK_REFLECTION_VISIBILITIES)[number];
export type BookReflectionSource = (typeof BOOK_REFLECTION_SOURCES)[number];

export const bookReflectionVisibilityEnum = pgEnum(
  'book_reflection_visibility',
  BOOK_REFLECTION_VISIBILITIES,
);

export const bookReflectionSourceEnum = pgEnum(
  'book_reflection_source',
  BOOK_REFLECTION_SOURCES,
);

export const bookReflections = pgTable(
  'book_reflections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => batches.id, { onDelete: 'cascade' }),
    paceGroupId: uuid('pace_group_id')
      .notNull()
      .references(() => paceGroups.id, { onDelete: 'cascade' }),
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'restrict' }),
    visibility: bookReflectionVisibilityEnum('visibility')
      .notNull()
      .default('private'),
    source: bookReflectionSourceEnum('source')
      .notNull()
      .default('telegram_import'),
    title: text('title'),
    content: text('content').notNull(),
    attendanceNumber: integer('attendance_number'),
    telegramChatId: text('telegram_chat_id'),
    telegramMessageId: bigint('telegram_message_id', {
      mode: 'number',
    }),
    postedAt: timestamp('posted_at').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('book_reflections_telegram_source_unique_idx')
      .on(table.telegramChatId, table.telegramMessageId)
      .where(
        sql`${table.telegramChatId} IS NOT NULL AND ${table.telegramMessageId} IS NOT NULL`,
      ),
    uniqueIndex('book_reflections_attendance_unique_idx')
      .on(
        table.profileId,
        table.paceGroupId,
        table.bookId,
        table.attendanceNumber,
      )
      .where(
        sql`${table.attendanceNumber} IS NOT NULL AND ${table.visibility} = 'public'`,
      ),
    index('book_reflections_batch_group_book_idx').on(
      table.batchId,
      table.paceGroupId,
      table.bookId,
    ),
    index('book_reflections_profile_posted_at_idx').on(
      table.profileId,
      table.postedAt,
    ),
    check(
      'book_reflections_attendance_number_check',
      sql`${table.attendanceNumber} IS NULL OR ${table.attendanceNumber} > 0`,
    ),
    check(
      'book_reflections_telegram_source_check',
      sql`(${table.source} = 'telegram_import' AND ${table.telegramChatId} IS NOT NULL AND ${table.telegramMessageId} IS NOT NULL) OR (${table.source} = 'in_app' AND ${table.telegramChatId} IS NULL AND ${table.telegramMessageId} IS NULL)`,
    ),
    check(
      'book_reflections_in_app_title_check',
      sql`${table.source} <> 'in_app' OR (${table.title} IS NOT NULL AND btrim(${table.title}) <> '')`,
    ),
    check(
      'book_reflections_in_app_attendance_null_check',
      sql`${table.source} <> 'in_app' OR ${table.attendanceNumber} IS NULL`,
    ),
    check(
      'book_reflections_telegram_import_public_check',
      sql`${table.source} <> 'telegram_import' OR ${table.visibility} = 'public'`,
    ),
  ],
);

export const bookReflectionsRelations = relations(
  bookReflections,
  ({ one }) => ({
    profile: one(profiles, {
      fields: [bookReflections.profileId],
      references: [profiles.id],
    }),
    batch: one(batches, {
      fields: [bookReflections.batchId],
      references: [batches.id],
    }),
    paceGroup: one(paceGroups, {
      fields: [bookReflections.paceGroupId],
      references: [paceGroups.id],
    }),
    book: one(books, {
      fields: [bookReflections.bookId],
      references: [books.id],
    }),
  }),
);

export type BookReflection = typeof bookReflections.$inferSelect;
export type NewBookReflection = typeof bookReflections.$inferInsert;
