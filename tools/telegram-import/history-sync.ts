import { and, eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchMemberships,
  batches,
  bookReflections,
  books,
  paceAdminAssignments,
  paceGroupMemberships,
  paceGroups,
  profiles,
} from '@/db/schema';

import type {
  AttendanceGroupSummary,
  AttendanceEvidence,
  HistoryParseIssue,
  HistoryReflectionCandidate,
} from './history-parser';
import { summarizeAttendance } from './history-parser';
import { normalizeForMatch } from './parse-caption';
import type { ImportConfig } from './config';

export type TaskPosterEvidence = {
  batchName: string;
  paceGroup: string;
  topicKey: number;
  senderId: string;
  senderName: string | null;
  telegramMessageIds: number[];
};

export type HistorySyncBatch = {
  config: ImportConfig;
  reflections: HistoryReflectionCandidate[];
  attendanceEvidence: AttendanceEvidence[];
  taskPosters: TaskPosterEvidence[];
  issues: HistoryParseIssue[];
};

export type HistorySyncResult = {
  lines: Array<{ level: 'info' | 'warning' | 'error'; text: string }>;
  counts: {
    profilesCreated: number;
    profilesFound: number;
    batchMembershipsCreated: number;
    paceGroupMembershipsCreated: number;
    paceAdminAssignmentsCreated: number;
    reflectionsCreated: number;
    reflectionsAlreadyImported: number;
    conflicts: number;
  };
  attendance: AttendanceGroupSummary[];
};

type ProfileState = {
  id: string;
  role: 'super_admin' | 'batch_admin' | 'pace_admin' | 'member';
};

function telegramUserId(senderId: string): bigint | null {
  const match = /^user(\d+)$/iu.exec(senderId);
  if (!match) return null;
  const id = BigInt(match[1]);
  return id > BigInt(0) ? id : null;
}

/**
 * Synchronizes only observed Telegram identities and public, numbered book
 * reflections. Existing roles, identity links, and memberships are preserved.
 */
export async function syncTelegramHistory(
  batchesInput: HistorySyncBatch[],
  options: { apply: boolean },
): Promise<HistorySyncResult> {
  const result: HistorySyncResult = {
    lines: [],
    counts: {
      profilesCreated: 0,
      profilesFound: 0,
      batchMembershipsCreated: 0,
      paceGroupMembershipsCreated: 0,
      paceAdminAssignmentsCreated: 0,
      reflectionsCreated: 0,
      reflectionsAlreadyImported: 0,
      conflicts: 0,
    },
    attendance: summarizeAttendance(batchesInput),
  };
  const log = (
    level: HistorySyncResult['lines'][number]['level'],
    text: string,
  ) => {
    result.lines.push({ level, text });
    if (level === 'error' || level === 'warning') result.counts.conflicts += 1;
  };
  for (const input of batchesInput) {
    for (const issue of input.issues) {
      log(
        'warning',
        `${issue.batchName} / ${issue.paceGroup} / message ${issue.telegramMessageId}: ${issue.reason}`,
      );
    }
  }

  await db.transaction(async (tx) => {
    const batchRows = new Map<string, { id: string; name: string }>();
    const groupsByBatchName = new Map<string, Map<string, string>>();
    const booksByTitle = new Map<
      string,
      { id: string; title: string } | null
    >();

    for (const input of batchesInput) {
      const [batch] = await tx
        .select({ id: batches.id, name: batches.name })
        .from(batches)
        .where(
          sql`lower(btrim(${batches.name})) = lower(btrim(${input.config.batch}))`,
        )
        .limit(1);
      if (!batch) {
        log(
          'error',
          `Batch "${input.config.batch}" is missing; reflections and identities for this batch were not synchronized.`,
        );
        continue;
      }
      batchRows.set(input.config.batch, batch);

      const existingGroups = await tx
        .select({ id: paceGroups.id, name: paceGroups.name })
        .from(paceGroups)
        .where(eq(paceGroups.batchId, batch.id));
      groupsByBatchName.set(
        input.config.batch,
        new Map(
          existingGroups.map((group) => [
            normalizeForMatch(group.name),
            group.id,
          ]),
        ),
      );
    }

    const bookRows = await tx
      .select({ id: books.id, title: books.title })
      .from(books);
    for (const book of bookRows) {
      const key = normalizeForMatch(book.title);
      booksByTitle.set(key, booksByTitle.has(key) ? null : book);
    }

    const identityNames = new Map<string, string | null>();
    const identityIds = new Map<string, bigint>();
    for (const input of batchesInput) {
      for (const reflection of input.reflections) {
        const id = telegramUserId(reflection.senderId);
        if (!id) {
          log(
            'warning',
            `Reflection message ${reflection.telegramMessageId} has no numeric Telegram sender id and cannot be linked to a profile.`,
          );
          continue;
        }
        identityIds.set(reflection.senderId, id);
        if (!identityNames.has(reflection.senderId) && reflection.senderName) {
          identityNames.set(reflection.senderId, reflection.senderName);
        }
      }
      for (const poster of input.taskPosters) {
        const id = telegramUserId(poster.senderId);
        if (!id) {
          log(
            'warning',
            `Task poster in ${poster.paceGroup} has no numeric Telegram sender id and cannot receive a profile or pace-admin assignment.`,
          );
          continue;
        }
        identityIds.set(poster.senderId, id);
        if (!identityNames.has(poster.senderId) && poster.senderName) {
          identityNames.set(poster.senderId, poster.senderName);
        }
      }
    }

    const numericIds = [...new Set(identityIds.values())];
    const existingProfiles =
      numericIds.length > 0
        ? await tx
            .select({
              id: profiles.id,
              telegramUserId: profiles.telegramUserId,
              role: profiles.role,
            })
            .from(profiles)
            .where(inArray(profiles.telegramUserId, numericIds))
        : [];
    const profilesByTelegramId = new Map<bigint, ProfileState>(
      existingProfiles.map((profile) => [
        profile.telegramUserId!,
        { id: profile.id, role: profile.role },
      ]),
    );

    const countedExistingProfiles = new Set<bigint>();
    for (const [senderId, telegramId] of identityIds) {
      let profile = profilesByTelegramId.get(telegramId);
      if (profile) {
        if (
          !profile.id.startsWith('dry-run:') &&
          !countedExistingProfiles.has(telegramId)
        ) {
          result.counts.profilesFound += 1;
          countedExistingProfiles.add(telegramId);
        }
        continue;
      }
      if (!options.apply) {
        result.counts.profilesCreated += 1;
        profilesByTelegramId.set(telegramId, {
          id: `dry-run:${telegramId}`,
          role: 'member',
        });
        continue;
      }

      const [created] = await tx
        .insert(profiles)
        .values({
          telegramUserId: telegramId,
          firstName: identityNames.get(senderId) ?? null,
        })
        .onConflictDoNothing({ target: profiles.telegramUserId })
        .returning({
          id: profiles.id,
          telegramUserId: profiles.telegramUserId,
          role: profiles.role,
        });
      if (created) {
        profile = { id: created.id, role: created.role };
        profilesByTelegramId.set(telegramId, profile);
        result.counts.profilesCreated += 1;
      } else {
        const [concurrentProfile] = await tx
          .select({
            id: profiles.id,
            telegramUserId: profiles.telegramUserId,
            role: profiles.role,
          })
          .from(profiles)
          .where(eq(profiles.telegramUserId, telegramId))
          .limit(1);
        if (!concurrentProfile) {
          throw new Error(
            `Could not resolve the profile for Telegram user ${senderId} after an insert conflict.`,
          );
        }
        profilesByTelegramId.set(telegramId, {
          id: concurrentProfile.id,
          role: concurrentProfile.role,
        });
      }
    }

    for (const input of batchesInput) {
      const batch = batchRows.get(input.config.batch);
      const groups = groupsByBatchName.get(input.config.batch);
      if (!batch || !groups) continue;

      for (const poster of input.taskPosters) {
        const telegramId = identityIds.get(poster.senderId);
        const profile = telegramId
          ? profilesByTelegramId.get(telegramId)
          : undefined;
        const groupId = groups.get(normalizeForMatch(poster.paceGroup));
        if (!profile || !groupId) {
          log(
            'warning',
            `Could not resolve the profile or pace group for a confirmed task poster in "${poster.paceGroup}".`,
          );
          continue;
        }

        if (options.apply) {
          const [assignment] = await tx
            .insert(paceAdminAssignments)
            .values({
              profileId: profile.id,
              paceGroupId: groupId,
              notes: `Confirmed Telegram task posts: ${poster.telegramMessageIds.join(', ')}`,
            })
            .onConflictDoNothing()
            .returning({ id: paceAdminAssignments.id });
          if (assignment) result.counts.paceAdminAssignmentsCreated += 1;
          if (profile.role === 'member') {
            await tx
              .update(profiles)
              .set({ role: 'pace_admin', updatedAt: new Date() })
              .where(eq(profiles.id, profile.id));
            profile.role = 'pace_admin';
          }
        } else {
          result.counts.paceAdminAssignmentsCreated += 1;
        }
      }

      const reflectionProfiles = new Set(
        input.reflections
          .map((reflection) => identityIds.get(reflection.senderId))
          .filter((id): id is bigint => id !== undefined)
          .map((id) => profilesByTelegramId.get(id)?.id)
          .filter((id): id is string => id !== undefined),
      );
      const reflectionProfileIds = [...reflectionProfiles].filter(
        (id) => !id.startsWith('dry-run:'),
      );
      const existingBatchMemberships =
        reflectionProfileIds.length > 0
          ? await tx
              .select({
                profileId: batchMemberships.profileId,
                status: batchMemberships.status,
              })
              .from(batchMemberships)
              .where(
                and(
                  eq(batchMemberships.batchId, batch.id),
                  inArray(batchMemberships.profileId, reflectionProfileIds),
                ),
              )
          : [];
      const existingPaceMemberships =
        reflectionProfileIds.length > 0
          ? await tx
              .select({
                profileId: paceGroupMemberships.profileId,
                paceGroupId: paceGroupMemberships.paceGroupId,
                status: paceGroupMemberships.status,
              })
              .from(paceGroupMemberships)
              .where(
                and(
                  eq(paceGroupMemberships.batchId, batch.id),
                  inArray(paceGroupMemberships.profileId, reflectionProfileIds),
                ),
              )
          : [];

      const reflectionsByProfile = new Map<
        string,
        HistoryReflectionCandidate[]
      >();
      for (const reflection of input.reflections) {
        const telegramId = identityIds.get(reflection.senderId);
        const profile = telegramId
          ? profilesByTelegramId.get(telegramId)
          : undefined;
        if (!profile) continue;
        const list = reflectionsByProfile.get(profile.id) ?? [];
        list.push(reflection);
        reflectionsByProfile.set(profile.id, list);
      }

      for (const [profileId, reflections] of reflectionsByProfile) {
        const memberships = existingBatchMemberships.filter(
          (membership) => membership.profileId === profileId,
        );
        if (memberships.length === 0) {
          const firstReflection = [...reflections].sort(
            (a, b) => a.postedAt.getTime() - b.postedAt.getTime(),
          )[0];
          if (options.apply) {
            await tx.insert(batchMemberships).values({
              profileId,
              batchId: batch.id,
              status: 'active',
              startDate: firstReflection.postedAt,
            });
          }
          result.counts.batchMembershipsCreated += 1;
        } else if (
          !memberships.some((membership) => membership.status === 'active')
        ) {
          log(
            'warning',
            `Existing ${memberships[0].status} batch membership for a reflection author was preserved.`,
          );
        }

        const activeMemberships = existingPaceMemberships.filter(
          (membership) =>
            membership.profileId === profileId &&
            membership.status === 'active',
        );
        const observedGroups = new Set(
          reflections.map((reflection) =>
            groups.get(normalizeForMatch(reflection.paceGroup)),
          ),
        );
        observedGroups.delete(undefined);
        const observedGroupIds = [...observedGroups].filter(
          (id): id is string => id !== undefined,
        );

        if (activeMemberships.length > 0) {
          const hasMismatch = activeMemberships.some(
            (membership) => !observedGroups.has(membership.paceGroupId),
          );
          if (hasMismatch) {
            log(
              'warning',
              `An existing active pace-group membership conflicts with historical reflection groups; no membership was changed.`,
            );
          }
          continue;
        }
        if (observedGroupIds.length !== 1) {
          if (observedGroupIds.length > 1) {
            log(
              'warning',
              `Reflections place one member in multiple pace groups in "${input.config.batch}"; no active pace-group membership was inferred.`,
            );
          }
          continue;
        }

        const groupId = observedGroupIds[0];
        const firstReflection = [...reflections]
          .filter(
            (reflection) =>
              groups.get(normalizeForMatch(reflection.paceGroup)) === groupId,
          )
          .sort((a, b) => a.postedAt.getTime() - b.postedAt.getTime())[0];
        if (options.apply) {
          await tx.insert(paceGroupMemberships).values({
            profileId,
            batchId: batch.id,
            paceGroupId: groupId,
            status: 'active',
            startDate: firstReflection.postedAt,
          });
        }
        result.counts.paceGroupMembershipsCreated += 1;
      }

      const seenAttendance = new Set<string>();
      const sortedReflections = [...input.reflections].sort(
        (a, b) =>
          a.postedAt.getTime() - b.postedAt.getTime() ||
          a.telegramMessageId - b.telegramMessageId,
      );
      for (const reflection of sortedReflections) {
        const telegramId = identityIds.get(reflection.senderId);
        const profile = telegramId
          ? profilesByTelegramId.get(telegramId)
          : undefined;
        const groupId = groups.get(normalizeForMatch(reflection.paceGroup));
        const book = booksByTitle.get(normalizeForMatch(reflection.bookTitle));
        if (!profile || !groupId || !book) {
          log(
            'warning',
            `Reflection message ${reflection.telegramMessageId} is missing a resolved profile, pace group, or catalog book and was not imported.`,
          );
          continue;
        }

        const attendanceUniqueKey = [
          profile.id,
          groupId,
          book.id,
          reflection.attendanceNumber,
        ].join(':');
        if (seenAttendance.has(attendanceUniqueKey)) {
          log(
            'warning',
            `Duplicate attendance number ${reflection.attendanceNumber} for "${reflection.bookTitle}" in "${reflection.paceGroup}" was not imported twice.`,
          );
          continue;
        }
        seenAttendance.add(attendanceUniqueKey);

        const existingSource = await tx
          .select({ id: bookReflections.id })
          .from(bookReflections)
          .where(
            and(
              eq(bookReflections.telegramChatId, reflection.telegramChatId),
              eq(
                bookReflections.telegramMessageId,
                reflection.telegramMessageId,
              ),
            ),
          )
          .limit(1);
        if (existingSource.length > 0) {
          result.counts.reflectionsAlreadyImported += 1;
          continue;
        }

        if (!options.apply) {
          result.counts.reflectionsCreated += 1;
          continue;
        }
        const [created] = await tx
          .insert(bookReflections)
          .values({
            profileId: profile.id,
            batchId: batch.id,
            paceGroupId: groupId,
            bookId: book.id,
            visibility: 'public',
            content: reflection.content,
            attendanceNumber: reflection.attendanceNumber,
            telegramChatId: reflection.telegramChatId,
            telegramMessageId: reflection.telegramMessageId,
            postedAt: reflection.postedAt,
          })
          .onConflictDoNothing()
          .returning({ id: bookReflections.id });
        if (created) {
          result.counts.reflectionsCreated += 1;
        } else {
          result.counts.reflectionsAlreadyImported += 1;
          log(
            'warning',
            `Reflection message ${reflection.telegramMessageId} conflicts with an existing attendance number or Telegram source record; it was preserved.`,
          );
        }
      }
    }
  });

  return result;
}
