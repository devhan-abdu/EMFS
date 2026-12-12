import { notFound } from 'next/navigation';

import { CatalogSequenceList } from '@/components/admin/batches/catalog-sequence-list';
import { PageHeader } from '@/components/shared/page-layout';
import { requireBatchAccess } from '@/lib/auth/authorize';
import {
  buildCatalogSequence,
  type CatalogSequenceGroup,
} from '@/lib/curriculum/catalog-sequence';
import { getBatchDetail } from '@/lib/services/batches/batch-detail';
import { getCatalog } from '@/lib/services/catalog/get-catalog';
import { listPaceGroupsForBatch } from '@/lib/services/pace-groups/pace-group';

async function getAllCatalogSlots() {
  const firstPage = await getCatalog({ page: 1, pageSize: 100 });
  if (!firstPage.ok) {
    throw new Error(
      firstPage.errors[0]?.message ?? 'Failed to load the catalog.',
    );
  }

  const remainingPages = await Promise.all(
    Array.from(
      { length: firstPage.data.pagination.totalPages - 1 },
      (_, index) => getCatalog({ page: index + 2, pageSize: 100 }),
    ),
  );

  const slots = [...firstPage.data.slots];
  for (const result of remainingPages) {
    if (!result.ok) {
      throw new Error(
        result.errors[0]?.message ?? 'Failed to load the catalog.',
      );
    }
    slots.push(...result.data.slots);
  }

  return slots.map(({ slot, book }) => ({
    slot,
    title: book.title,
    pageCount: book.pageCount,
  }));
}

export default async function BatchCatalogPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  await requireBatchAccess(batchId);

  const [batch, groups, slots] = await Promise.all([
    getBatchDetail(batchId),
    listPaceGroupsForBatch({ batchId, includeArchived: false }),
    getAllCatalogSlots(),
  ]);
  if (!batch) notFound();

  const sequenceGroups: CatalogSequenceGroup[] = groups.map((group) => ({
    id: group.id,
    name: group.name,
    minPages: group.minPages,
    maxPages: group.maxPages,
  }));
  const entries = buildCatalogSequence({
    batch,
    groups: sequenceGroups,
    slots,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Batch workspace"
        title="Catalog sequence"
        description={`${batch.name} · the shared reading order for this batch`}
      />

      <div className="rounded-2xl border border-border bg-surface-container p-4">
        <p className="text-sm font-medium text-foreground">
          Read-only reference. Managed by Catalog Admin.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Completion dates are estimates from the batch start date, reading-day
          cadence, book page counts, and each group&apos;s maximum pages per
          day. The current schedule engine does not include date-range breaks in
          these projections.
        </p>
      </div>

      <CatalogSequenceList entries={entries} groups={sequenceGroups} />
    </div>
  );
}
