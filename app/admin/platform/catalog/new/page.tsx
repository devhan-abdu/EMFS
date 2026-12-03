import Link from 'next/link';
import type { Metadata } from 'next';
import { ChevronLeft } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-layout';
import { AddBookForm } from '@/components/admin/catalog/add-book-form';
import { requireSuperAdmin } from '@/lib/auth/authorize';

export const metadata: Metadata = {
  title: 'Add to the catalog — EMFSC Book Shelf Admin',
  description: 'Add a book to the EMFSC reading sequence.',
  openGraph: {
    title: 'Add to the catalog — EMFSC Book Shelf Admin',
    description: 'Add a book to the reading sequence.',
  },
};

export default async function NewCatalogEntryPage() {
  await requireSuperAdmin();

  return (
    <div className="space-y-8">
      <Link
        href="/admin/platform/catalog"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        Back to catalog
      </Link>

      <PageHeader
        eyebrow="Curriculum"
        title="Add a book"
        description="Each book occupies one slot in the shared reading order."
      />

      <AddBookForm />
    </div>
  );
}
