import {
  pgTable,
  text,
  timestamp,
  integer,
  uuid,
  unique,
} from 'drizzle-orm/pg-core';
import { catalogSlots } from './catalog-slots';

export const books = pgTable(
  'books',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    author: text('author'),
    coverUrl: text('cover_url'),
    summary: text('summary'),
    pageCount: integer('page_count'),
    catalogSlotId: uuid('catalog_slot_id')
      .notNull()
      .references(() => catalogSlots.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    unique('books_catalog_slot_unique').on(table.catalogSlotId),
    unique('books_id_catalog_slot_unique').on(table.id, table.catalogSlotId),
  ],
);

export type Book = typeof books.$inferSelect;
export type NewBook = typeof books.$inferInsert;
