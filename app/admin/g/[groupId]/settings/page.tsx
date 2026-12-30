import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { PageHeader } from '@/components/shared/page-layout';
import { SettingsAndOffsetsView } from '@/components/admin/settings/settings-and-offsets-view';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { getPaceGroupSettingsPageData } from '@/lib/services/batches/batch-settings';

export const metadata: Metadata = {
  title: 'Settings & offsets — Pace-group workspace',
};

type Props = {
  params: Promise<{ groupId: string }>;
};

export default async function PaceGroupSettingsPage({ params }: Props) {
  const { groupId } = await params;
  try {
    await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) redirect('/admin');
    throw error;
  }

  const data = await getPaceGroupSettingsPageData(groupId);
  if (!data) notFound();

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Settings & offsets"
        description={`${data.group.name} · cadence and break configuration`}
      />

      <SettingsAndOffsetsView
        batch={{
          id: data.group.batchId,
          name: data.group.batchName,
          readingDays: data.group.readingDays,
          attendanceDay: data.group.attendanceDay,
          attendanceTime: data.group.attendanceTime,
          attendanceCloseTime: data.group.attendanceCloseTime,
        }}
        currentGroup={{
          id: data.group.id,
          name: data.group.name,
          readingDays: data.group.readingDays,
          attendanceDay: data.group.attendanceDay,
          attendanceTime: data.group.attendanceTime,
          attendanceCloseTime: data.group.attendanceCloseTime,
        }}
        initialBreaks={data.breaks}
        role="pace_admin"
        initialScopeId={data.group.id}
      />
    </div>
  );
}
