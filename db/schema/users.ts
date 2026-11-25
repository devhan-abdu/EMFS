import {
  pgTable,
  text,
  timestamp,
  pgEnum,
  uuid,
  boolean,
  bigint,
} from 'drizzle-orm/pg-core';

import { user } from './auth';

export const roleEnum = pgEnum('role', [
  'super_admin',
  'batch_admin',
  'pace_admin',
  'member',
]);

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().defaultRandom(),

  authUserId: text('auth_user_id')
    .unique()
    .references(() => user.id, {
      onDelete: 'cascade',
    }),

  role: roleEnum('role').notNull().default('member'),

  isSuperAdmin: boolean('is_super_admin').notNull().default(false),

  firstName: text('first_name'),
  fatherName: text('father_name'),
  grandfatherName: text('grandfather_name'),

  telegramUsername: text('telegram_username'),
  telegramUserId: bigint('telegram_user_id', {
    mode: 'bigint',
  }).unique(),
  telegramDmAllowed: boolean('telegram_dm_allowed').notNull().default(false),
  phone: text('phone'),
  telegramLinkedAt: timestamp('telegram_linked_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),

  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export type Profile = typeof profiles.$inferSelect;

export type NewProfile = typeof profiles.$inferInsert;
