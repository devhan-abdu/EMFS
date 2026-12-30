import { notFound } from 'next/navigation';
import type { Metadata } from 'next';

import { AttendanceWorkspace } from '@/components/admin/pace-groups/attendance-workspace';
import { PageHeader } from '@/components/shared/page-layout';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { productDateKey } from '@/lib/curriculum/schedule';
import { getPaceGroupAttendanceWorkspaceData } from '@/lib/services/curriculum/attendance-workspace';
import { resolveMemberScope } from '@/lib/services/curriculum/members';

export const metadata: Metadata = {
  title: 'Attendance — EMFSC Book Shelf Admin',
};

type Props = {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{ week?: string }>;
};

export default async function PaceGroupAttendancePage({
  params,
  searchParams,
}: Props) {
  const [{ groupId }, { week }] = await Promise.all([params, searchParams]);
  let currentUser: Awaited<ReturnType<typeof requirePaceGroupAccess>>;
  try {
    currentUser = await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) notFound();
    throw error;
  }

  // Super admins and this batch's admins see everyone; pace admins see their assigned members.
  const scope = await resolveMemberScope(currentUser, groupId);
  const data = await getPaceGroupAttendanceWorkspaceData(
    groupId,
    productDateKey(new Date()),
    scope,
    week,
  );
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pace-group workspace"
        title="Attendance & reflections"
        description={`${data.group.name} · weekly attendance post and who has submitted`}
      />
      <AttendanceWorkspace data={data} />
    </div>
  );
}
