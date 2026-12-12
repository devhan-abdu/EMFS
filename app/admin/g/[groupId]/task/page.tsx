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

  const workspaceData = await getPaceGroupTaskWorkspaceData(groupId);
  if (!workspaceData) notFound();

  const editingStepId = Array.isArray(query.editStep)
    ? query.editStep[0]
    : query.editStep;
  const editingTaskId = Array.isArray(query.editTask)
    ? query.editTask[0]
    : query.editTask;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Pace-group workspace"
        title="Daily tasks"
        description={`${workspaceData.group.name} · prepare today’s task and manage the book schedule`}
      />
      <CurriculumTaskRoadmap
        batchId={workspaceData.group.batchId}
        group={workspaceData.roadmapGroup}
        initialActiveId={editingTaskId ?? editingStepId}
        today={productDateKey(new Date())}
      />
    </div>
  );
}
