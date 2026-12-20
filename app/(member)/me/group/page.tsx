import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { requireTelegramSession } from '@/lib/auth/authorize';
import { getMemberGroupInfo } from '@/lib/services/progress/member-group';
import { PaceGroupCard } from '@/components/member/group/pace-group-card';
import { PageHeader } from '@/components/shared/page-layout';

export const metadata: Metadata = {
  title: 'My pace group — EMFSC Book Shelf',
  description:
    'View your batch, pace group schedule, assigned admin, and current book.',
  openGraph: {
    title: 'My pace group — EMFSC Book Shelf',
    description: 'Your batch and pace group information at a glance.',
  },
};

export default async function MemberGroupPage() {
  let currentUser;
  try {
    currentUser = await requireTelegramSession();
  } catch {
    redirect('/telegram');
  }

  const groupInfo = await getMemberGroupInfo(currentUser.profile.id);
  if (groupInfo.kind !== 'ready') {
    redirect('/me');
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={groupInfo.batchName}
        title="My pace group"
        description="Your current reading circle, schedule, and active book."
      />
      <PaceGroupCard
        batchName={groupInfo.batchName}
        batchStartDate={groupInfo.batchStartDate}
        readingDaysPerWeek={groupInfo.readingDaysPerWeek}
        paceGroupName={groupInfo.paceGroupName}
        minPages={groupInfo.paceGroupMinPages}
        maxPages={groupInfo.paceGroupMaxPages}
        joinedAt={groupInfo.joinedAt}
        assignedAdminName={groupInfo.assignedAdminName}
        activeBook={groupInfo.activeBook}
      />
    </div>
  );
}
