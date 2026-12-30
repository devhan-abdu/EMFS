import { notFound } from 'next/navigation';

import { CurriculumTaskRoadmap } from '@/components/admin/curriculum/curriculum-task-roadmap';
import { PageHeader } from '@/components/shared/page-layout';
import { AuthzError, requirePaceGroupAccess } from '@/lib/auth/authorize';
import { productDateKey } from '@/lib/curriculum/schedule';
import { getPaceGroupTaskWorkspaceData } from '@/lib/services/curriculum/task-roadmap';

type Props = {
  params: Promise<{ groupId: string }>;
  searchParams: Promise<{
    editStep?: string | string[];
    editTask?: string | string[];
  }>;
};

const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

/** Reading tasks only. Attendance lives on /attendance. */
export default async function PaceGroupTasksPage({
  params,
  searchParams,
}: Props) {
  const [{ groupId }, query] = await Promise.all([params, searchParams]);
  try {
    await requirePaceGroupAccess(groupId);
  } catch (error) {
    if (error instanceof AuthzError) notFound();
    throw error;
  }

  const today = productDateKey(new Date());
  const workspaceData = await getPaceGroupTaskWorkspaceData(groupId, today);
  if (!workspaceData) notFound();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pace-group workspace"
        title="Daily tasks"
        description={`${workspaceData.group.name} · prepare today’s reading task and manage the book’s steps`}
      />
      <CurriculumTaskRoadmap
        batchId={workspaceData.group.batchId}
        group={workspaceData.roadmapGroup}
        initialActiveId={first(query.editTask) ?? first(query.editStep)}
        today={today}
      />
    </div>
  );
}
