import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { PaceOverview } from '@/components/admin/pace-groups/pace-overview';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { productDateKey } from '@/lib/curriculum/schedule';
import { resolveMemberScope } from '@/lib/services/curriculum/members';
import { getPaceGroupOverviewData } from '@/lib/services/curriculum/pace-overview';

export const metadata: Metadata = {
  title: 'Pace-group workspace — EMFSC Book Shelf Admin',
};

type Props = {
  params: Promise<{ groupId: string }>;
};

/**
 * The overview adapts to today:
 * - reading day → today's task (prepare / publish / completion)
 * - attendance day → post the weekly template, then who submitted
 * - break day → break name, end date and when reading resumes
 * - rest day → next reading or attendance day
 * Plus the book runway: next book from 3 steps left, or an alert to batch & super admins.
 */
export default async function PaceGroupWorkspacePage({ params }: Props) {
  const { groupId } = await params;
  let currentUser: Awaited<ReturnType<typeof requirePaceGroupAccess>>;
  try {
    currentUser = await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) redirect('/admin');
    throw error;
  }

  // Super admins and this batch's admins see everyone; pace admins see their assigned members.
  const scope = await resolveMemberScope(currentUser, groupId);
  const data = await getPaceGroupOverviewData(
    groupId,
    productDateKey(new Date()),
    scope,
  );
  if (!data) notFound();

  return (
    <PaceOverview
      groupId={groupId}
      firstName={currentUser.profile.firstName ?? ''}
      data={data}
    />
  );
}
