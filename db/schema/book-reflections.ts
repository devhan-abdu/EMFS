import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { attendanceWeeks } from './attendance';
import { books } from './books';
import { paceGroups } from './pace-groups';
import { profiles } from './users';

export const BOOK_REFLECTION_VISIBILITIES = ['public', 'private'] as const;

export const bookReflectionVisibilityEnum = pgEnum(
  'book_reflection_visibility',
  BOOK_REFLECTION_VISIBILITIES,
);

export const bookReflections = pgTable(
  'book_reflections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    paceGroupId: uuid('pace_group_id')
      .notNull()
      .references(() => paceGroups.id, { onDelete: 'cascade' }),
    bookId: uuid('book_id')
      .notNull()
      .references(() => books.id, { onDelete: 'restrict' }),
    visibility: bookReflectionVisibilityEnum('visibility')
      .notNull()
      .default('public'),
    content: text('content').notNull(),
    /** null = not an attendance reflection */
    weekId: uuid('week_id'),
    telegramChatId: text('telegram_chat_id').notNull(),
    telegramMessageId: bigint('telegram_message_id', {
      mode: 'number',
    }).notNull(),
    postedAt: timestamp('posted_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex('book_reflections_telegram_source_unique_idx').on(
      table.telegramChatId,
      table.telegramMessageId,
    ),
    // The week must belong to the same pace group and book as the reflection.
    foreignKey({
      name: 'book_reflections_week_fk',
      columns: [table.weekId, table.paceGroupId, table.bookId],
      foreignColumns: [
        attendanceWeeks.id,
        attendanceWeeks.paceGroupId,
        attendanceWeeks.bookId,
      ],
    }),
    uniqueIndex('book_reflections_week_profile_unique_idx')
      .on(table.weekId, table.profileId)
      .where(
        sql`${table.weekId} IS NOT NULL AND ${table.visibility} = 'public'`,
      ),
    // For counting all submissions of a week (public and private).
    index('book_reflections_week_profile_idx').on(
      table.weekId,
      table.profileId,
    ),
    index('book_reflections_batch_group_book_idx').on(
      table.paceGroupId,
      table.bookId,
    ),
    index('book_reflections_profile_posted_at_idx').on(
      table.profileId,
      table.postedAt,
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
    paceGroup: one(paceGroups, {
      fields: [bookReflections.paceGroupId],
      references: [paceGroups.id],
    }),
    book: one(books, {
      fields: [bookReflections.bookId],
      references: [books.id],
    }),
    week: one(attendanceWeeks, {
      fields: [bookReflections.weekId],
      references: [attendanceWeeks.id],
    }),
  }),
);

export type BookReflection = typeof bookReflections.$inferSelect;
export type NewBookReflection = typeof bookReflections.$inferInsert;
