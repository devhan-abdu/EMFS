import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { batches, paceGroups } from '@/db/schema';
import { findActiveMembershipAnywhere } from '@/lib/services/membership';

export type PaceGroupOption = {
  id: string;
  name: string;
  minPages: number;
};
export type BatchForApplication = {
  batch: {
    id: string;
    name: string;
    registrationOpen: boolean;
  } | null;
  paceGroups: PaceGroupOption[];
  existingMembership: {
    status: string;
    batchId: string;
  } | null;
};
export async function getBatchForApplication(
  batchId: string,
  profileId: string,
): Promise<BatchForApplication> {
  const [batch, groups, existingMembership] = await Promise.all([
    db.query.batches.findFirst({ where: eq(batches.id, batchId) }),
    db.query.paceGroups.findMany({ where: eq(paceGroups.batchId, batchId) }),
    findActiveMembershipAnywhere(profileId),
  ]);

  return {
    batch: batch
      ? {
          id: batch.id,
          name: batch.name,
          registrationOpen: batch.registrationOpen,
        }
      : null,

    paceGroups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      minPages: group.minPages,
    })),

    existingMembership: existingMembership
      ? {
          status: existingMembership.status,
          batchId: existingMembership.batchId,
        }
      : null,
  };
}
