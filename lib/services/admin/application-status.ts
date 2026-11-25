import { and, desc, eq, inArray, type SQL } from 'drizzle-orm';

import { db } from '@/db';
import { applications, batches, batchMemberships, profiles } from '@/db/schema';
import type { CurrentUser } from '@/lib/auth/session';
import { getAuthorizedBatchIds } from '@/lib/auth/authorize';

export type ApplicationStatus = 'pending' | 'approved' | 'active' | 'rejected';

export type AdminApplication = {
  id: string;
  profileId: string;
  batchId: string;
  name: string;
  email: string;
  batch: string;
  appliedOn: string;
  status: ApplicationStatus;
};

function deriveStatus(
  membershipStatus: string | null | undefined,
): ApplicationStatus {
  if (!membershipStatus || membershipStatus === 'applied') return 'pending';
  if (membershipStatus === 'rejected') return 'rejected';
  if (membershipStatus === 'approved') return 'approved';
  return 'active';
}

export async function getAdminApplications(
  batchId?: string,
  userContext?: CurrentUser,
): Promise<AdminApplication[]> {
  const conditions: SQL[] = [];

  if (userContext) {
    const authBatchIds = await getAuthorizedBatchIds(userContext);
    if (authBatchIds !== 'all') {
      if (authBatchIds.length === 0) return [];
      if (batchId) {
        if (!authBatchIds.includes(batchId)) {
          return []; // Prevents client-controlled scope bypass
        }
        conditions.push(eq(applications.batchId, batchId));
      } else {
        conditions.push(inArray(applications.batchId, authBatchIds));
      }
    } else if (batchId) {
      conditions.push(eq(applications.batchId, batchId));
    }
  } else if (batchId) {
    conditions.push(eq(applications.batchId, batchId));
  }

  const query = db
    .select({
      id: applications.id,
      profileId: applications.profileId,
      batchId: applications.batchId,
      email: applications.email,
      createdAt: applications.createdAt,
      batchName: batches.name,
      firstName: profiles.firstName,
      fatherName: profiles.fatherName,
      membershipStatus: batchMemberships.status,
    })
    .from(applications)
    .leftJoin(batches, eq(applications.batchId, batches.id))
    .leftJoin(profiles, eq(applications.profileId, profiles.id))
    .leftJoin(
      batchMemberships,
      and(
        eq(batchMemberships.profileId, applications.profileId),
        eq(batchMemberships.batchId, applications.batchId),
      ),
    );

  const rows = await (conditions.length > 0
    ? query.where(and(...conditions)).orderBy(desc(applications.createdAt))
    : query.orderBy(desc(applications.createdAt)));

  return rows.map((row) => {
    const status = deriveStatus(row.membershipStatus);

    return {
      id: row.id,
      profileId: row.profileId,
      batchId: row.batchId,
      name: row.firstName
        ? `${row.firstName} ${row.fatherName ?? ''}`.trim()
        : `${row.firstName} ${row.fatherName}`.trim(),
      email: row.email,
      batch: row.batchName ?? '—',
      appliedOn: new Date(row.createdAt).toLocaleDateString(),
      status,
    };
  });
}
