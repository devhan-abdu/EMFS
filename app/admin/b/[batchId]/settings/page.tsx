import { notFound } from 'next/navigation';

import { PageHeader } from '@/components/shared/page-layout';
import { SettingsAndOffsetsView } from '@/components/admin/settings/settings-and-offsets-view';
import { requireBatchAccess } from '@/lib/auth/authorize';
import { getBatchSettingsPageData } from '@/lib/services/batches/batch-settings';

export default async function BatchSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ batchId: string }>;
  searchParams?: Promise<{ scope?: string }>;
}) {
  const { batchId } = await params;
  const currentUser = await requireBatchAccess(batchId);

  const data = await getBatchSettingsPageData(batchId);
  if (!data) notFound();

  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const initialScopeId = resolvedSearchParams?.scope ?? 'all';
  const role = currentUser.profile.isSuperAdmin ? 'super_admin' : 'batch_admin';

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Settings & offsets"
        description={`${data.batch.name} · cadence and break configuration`}
      />

      <SettingsAndOffsetsView
        batch={data.batch}
        paceGroups={data.paceGroups}
        initialBreaks={data.breaks}
        role={role}
        initialScopeId={initialScopeId}
      />
    </div>
  );
}
