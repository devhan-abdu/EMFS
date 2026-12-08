import {
  pgTable,
  text,
  timestamp,
  uuid,
  unique,
  index,
} from 'drizzle-orm/pg-core';
import { profiles } from './users';
import { paceGroups } from './pace-groups';
import { relations } from 'drizzle-orm';

export const PACE_ADMIN_PROFILE_GROUP_UNIQUE =
  'pace_admin_profile_group_unique';

export const paceAdminAssignments = pgTable(
  'pace_admin_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    paceGroupId: uuid('pace_group_id')
      .notNull()
      .references(() => paceGroups.id, { onDelete: 'cascade' }),
    assignedBy: uuid('assigned_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    notes: text('notes'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (table) => [
    unique(PACE_ADMIN_PROFILE_GROUP_UNIQUE).on(
      table.profileId,
      table.paceGroupId,
    ),
    index('pace_admin_assignments_profile_id_idx').on(table.profileId),
    index('pace_admin_assignments_pace_group_id_idx').on(table.paceGroupId),
  ],
);

export const paceAdminAssignmentsRelations = relations(
  paceAdminAssignments,
  ({ one }) => ({
    profile: one(profiles, {
      fields: [paceAdminAssignments.profileId],
      references: [profiles.id],
    }),
    paceGroup: one(paceGroups, {
      fields: [paceAdminAssignments.paceGroupId],
      references: [paceGroups.id],
    }),
  }),
);

export type PaceAdminAssignment = typeof paceAdminAssignments.$inferSelect;
export type NewPaceAdminAssignment = typeof paceAdminAssignments.$inferInsert;
