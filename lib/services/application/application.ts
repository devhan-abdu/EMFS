import { eq, and, inArray, count } from 'drizzle-orm';
import { db } from '@/db';
import {
  applications,
  batches,
  batchMemberships,
  membershipAuditLogs,
  paceGroups,
  profiles,
} from '@/db/schema';
import type { CreateApplicationInput } from '@/lib/validations/application';
import {
  activateApproved,
  createBatchMembership,
  NON_TERMINAL_STATUSES,
} from '@/lib/services/membership';
import { addToWaitlist } from './waitlist';
import { assignMemberToPaceGroup } from '../pace-groups/placement';

export type ApplicationErrorCode =
  | 'TELEGRAM_REQUIRED'
  | 'BATCH_NOT_FOUND'
  | 'ALREADY_APPLIED'
  | 'INVALID_PACE_GROUP'
  | 'DATABASE_ERROR';

export class ApplicationError extends Error {
  code: ApplicationErrorCode;
  constructor(code: ApplicationErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'ApplicationError';
  }
}
// bc know before application the user telegram id exist
export type ApplicationOutcome = 'active' | 'waitlisted';

export type CreateApplicationResult = {
  application: typeof applications.$inferSelect;
  outcome: ApplicationOutcome;
  placed: boolean;
};

export async function createApplication(
  profileId: string,
  input: CreateApplicationInput,
): Promise<CreateApplicationResult> {
  try {
    return await db.transaction(async (tx) => {
      const [batch] = await tx
        .select()
        .from(batches)
        .where(eq(batches.id, input.batchId))
        .for('update');

      if (!batch) {
        throw new ApplicationError(
          'BATCH_NOT_FOUND',
          `Batch '${input.batchId}' not found.`,
        );
      }

      const profile = await tx.query.profiles.findFirst({
        where: eq(profiles.id, profileId),
      });
      if (!profile?.telegramUserId) {
        throw new ApplicationError(
          'TELEGRAM_REQUIRED',
          'Open the application from Telegram.',
        );
      }

      const existingMembership = await tx.query.batchMemberships.findFirst({
        where: and(
          eq(batchMemberships.profileId, profileId),
          inArray(batchMemberships.status, NON_TERMINAL_STATUSES),
        ),
      });

      if (existingMembership) {
        throw new ApplicationError(
          'ALREADY_APPLIED',
          'You already have an active application or membership for a batch.',
        );
      }

      if (input.preferredPaceGroupId) {
        const group = await tx.query.paceGroups.findFirst({
          where: and(
            eq(paceGroups.id, input.preferredPaceGroupId),
            eq(paceGroups.batchId, input.batchId),
            eq(paceGroups.archived, false),
          ),
        });
        if (!group)
          throw new ApplicationError(
            'INVALID_PACE_GROUP',
            'That pace group is not available.',
          );
      }
      const [{ activeCount }] = await tx
        .select({
          activeCount: count(),
        })
        .from(batchMemberships)
        .where(
          and(
            eq(batchMemberships.batchId, input.batchId),
            inArray(batchMemberships.status, ['approved', 'active']),
          ),
        );

      const capacityRemains = Number(activeCount) < batch.maxMembers;

      await tx
        .update(profiles)
        .set({
          firstName: input.firstName,
          fatherName: input.fatherName,
          grandfatherName: input.grandfatherName ?? null,
          phone: input.phoneNumber,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, profileId));

      const [application] = await tx
        .insert(applications)
        .values({
          profileId,
          batchId: input.batchId,
          firstName: input.firstName,
          fatherName: input.fatherName,
          grandfatherName: input.grandfatherName ?? null,
          email: profile.telegramUsername ?? `tg-${profile.telegramUserId}`,
          telegramUsername: profile.telegramUsername,
          phoneNumber: input.phoneNumber,
          preferredPaceGroupId: input.preferredPaceGroupId ?? null,
          requestedPagesPerDay: input.requestedPagesPerDay ?? null,
        })
        .returning();

      if (batch.registrationOpen && capacityRemains) {
        await createBatchMembership(profileId, input.batchId, 'approved', tx);

        if (Number(activeCount) + 1 >= batch.maxMembers) {
          await tx
            .update(batches)
            .set({
              registrationOpen: false,
              updatedAt: new Date(),
            })
            .where(eq(batches.id, input.batchId));
        }

        await tx.insert(membershipAuditLogs).values({
          memberId: profileId,
          fromState: 'applied',
          toState: 'approved',
          fromBatchId: input.batchId,
          toBatchId: input.batchId,
          actorId: null,
          reason: 'Auto-approved: capacity available at submission time',
          timestamp: new Date(),
        });

        await activateApproved(
          profileId,
          input.batchId,
          null,
          'Activated: Telegram identity verified at application',
          tx,
        );

        let placed = false;
        if (input.preferredPaceGroupId) {
          await assignMemberToPaceGroup(
            {
              batchId: input.batchId,
              profileId,
              paceGroupId: input.preferredPaceGroupId,
            },
            null,
            tx,
          );
          placed = true;
        }
        return { application, outcome: 'active' as const, placed };
      }

      await addToWaitlist(profileId, input.batchId, tx);
      return { application, outcome: 'waitlisted' as const, placed: false };
    });
  } catch (error) {
    if (error instanceof ApplicationError) {
      throw error;
    }

    console.error('Database error during application creation:', error);

    throw new ApplicationError(
      'DATABASE_ERROR',
      'Unable to complete your application. Please try again.',
    );
  }
}
