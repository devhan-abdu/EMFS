import { pgTable, timestamp, uuid, primaryKey } from 'drizzle-orm/pg-core';
import { profiles } from './users';
import { batches } from './batches';

export const batchAdmins = pgTable(
  'batch_admins',
  {
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => batches.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.profileId, table.batchId] })],
);
