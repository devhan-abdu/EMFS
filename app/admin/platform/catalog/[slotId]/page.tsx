import Link from 'next/link';
import type { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { notFound } from 'next/navigation';
import { z } from 'zod';

import { CatalogBankViewer } from '@/components/admin/catalog/catalog-bank-viewer';
import { BookCoverThumb } from '@/components/catalog/book-cover-thumb';
import { PageHeader } from '@/components/shared/page-layout';
import { requireSuperAdmin } from '@/lib/auth/authorize';
import { getCatalogSlot } from '@/lib/services/catalog/get-catalog-slot';

export const metadata: Metadata = {
  title: 'Catalog task bank — EMFSC Book Shelf Admin',
  description: 'Browse the shared task bank by reading pace and step.',
};

export default async function CatalogSlotPage({
  params,
}: {
  params: Promise<{ slotId: string }>;
}) {
  await requireSuperAdmin();
  const { slotId } = await params;
  if (!z.string().uuid().safeParse(slotId).success) notFound();

  const catalog = await getCatalogSlot(slotId);
  if (!catalog) notFound();

  return (
    <div className="w-full max-w-full overflow-hidden space-y-8">
      <Link
        href="/admin/platform/catalog"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        Back to catalog
      </Link>

      <div className="flex flex-col gap-4 min-w-0 sm:flex-row sm:items-center">
        <BookCoverThumb
          coverUrl={catalog.book.coverUrl}
          title={catalog.book.title}
          seed={catalog.book.id}
          sizes="96px"
          className="h-28 w-20 shrink-0 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <PageHeader
            eyebrow={`Catalog slot ${catalog.slot}`}
            title={catalog.book.title}
            description={`${catalog.book.author ?? 'Unknown author'} · ${
              catalog.book.pageCount
                ? `${catalog.book.pageCount} pages`
                : 'Page count not set'
            }`}
          />
        </div>
      </div>

      <CatalogBankViewer catalog={catalog} />
    </div>
  );
}
