import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { PaceOverview } from '@/components/admin/pace-groups/pace-overview';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { productDateKey } from '@/lib/curriculum/schedule';
import { getPaceGroupOverviewData } from '@/lib/services/curriculum/pace-overview';

export const metadata: Metadata = {
  title: 'Pace-group workspace — EMFSC Book Shelf Admin',
};

type Props = {
  params: Promise<{ groupId: string }>;
};

export default async function PaceGroupWorkspacePage({ params }: Props) {
  const { groupId } = await params;
  let currentUser: Awaited<ReturnType<typeof requirePaceGroupAccess>>;
  try {
    currentUser = await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) redirect('/admin');
    throw error;
  }

  const overviewData = await getPaceGroupOverviewData(
    groupId,
    productDateKey(new Date()),
  );
  if (!overviewData) notFound();

  return (
    <PaceOverview
      groupId={groupId}
      firstName={currentUser.profile.firstName ?? ''}
      data={overviewData}
    />
  );
}
