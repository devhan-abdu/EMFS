import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { MemberDetailWorkspace } from '@/components/admin/pace-groups/member-detail-workspace';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { productDateKey } from '@/lib/curriculum/schedule';
import { getPaceGroupMemberDetail } from '@/lib/services/curriculum/member-activity';
import { resolveMemberScope } from '@/lib/services/curriculum/members';

export const metadata: Metadata = {
  title: 'Member activity — EMFSC Book Shelf Admin',
};

type Props = {
  params: Promise<{ groupId: string; memberId: string }>;
};

export default async function PaceGroupMemberDetailPage({ params }: Props) {
  const { groupId, memberId } = await params;

  let currentUser: Awaited<ReturnType<typeof requirePaceGroupAccess>>;
  try {
    currentUser = await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) redirect('/admin');
    throw error;
  }

  const scope = await resolveMemberScope(currentUser, groupId);
  const data = await getPaceGroupMemberDetail(
    groupId,
    memberId,
    productDateKey(new Date()),
    scope,
  );
  if (!data) notFound();

  return <MemberDetailWorkspace data={data} />;
}
