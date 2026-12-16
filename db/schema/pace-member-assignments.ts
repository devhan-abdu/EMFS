import {
  index,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { isNull } from 'drizzle-orm';
import { profiles } from './users';
import { paceGroups } from './pace-groups';

export const paceMemberAssignmentSourceEnum = pgEnum(
  'pace_member_assignment_source',
  ['manual', 'automatic'],
);

export const paceMemberAssignments = pgTable(
  'pace_member_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    paceGroupId: uuid('pace_group_id')
      .notNull()
      .references(() => paceGroups.id, { onDelete: 'cascade' }),
    paceAdminProfileId: uuid('pace_admin_profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    assignedByProfileId: uuid('assigned_by_profile_id').references(
      () => profiles.id,
      { onDelete: 'set null' },
    ),
    source: paceMemberAssignmentSourceEnum('source').notNull(),
    startedAt: timestamp('started_at').notNull().defaultNow(),
    endedAt: timestamp('ended_at'),
  },
  (table) => [
    uniqueIndex('pace_member_assignments_active_member_group_unique')
      .on(table.profileId, table.paceGroupId)
      .where(isNull(table.endedAt)),
    index('pace_member_assignments_group_admin_active_idx')
      .on(table.paceGroupId, table.paceAdminProfileId)
      .where(isNull(table.endedAt)),
    index('pace_member_assignments_profile_group_history_idx').on(
      table.profileId,
      table.paceGroupId,
      table.startedAt,
    ),
  ],
);

export type PaceMemberAssignment = typeof paceMemberAssignments.$inferSelect;
