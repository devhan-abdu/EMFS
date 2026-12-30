import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { MembersWorkspace } from '@/components/admin/pace-groups/members-workspace';
import { PageHeader } from '@/components/shared/page-layout';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { productDateKey } from '@/lib/curriculum/schedule';
import { getPaceGroupMembersData } from '@/lib/services/curriculum/member-activity';
import { resolveMemberScope } from '@/lib/services/curriculum/members';

export const metadata: Metadata = {
  title: 'Members — EMFSC Book Shelf Admin',
};

type Props = { params: Promise<{ groupId: string }> };

export default async function PaceGroupMembersPage({ params }: Props) {
  const { groupId } = await params;

  let currentUser: Awaited<ReturnType<typeof requirePaceGroupAccess>>;
  try {
    currentUser = await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) notFound();
    throw error;
  }

  const scope = await resolveMemberScope(currentUser, groupId);
  const data = await getPaceGroupMembersData(
    groupId,
    productDateKey(new Date()),
    scope,
  );
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pace-group workspace"
        title="Members"
        description={`${data.group.name} · reading streaks, attendance, and direct outreach`}
      />
      <MembersWorkspace data={data} />
    </div>
  );
}
