import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { requireTelegramSession } from '@/lib/auth/authorize';
import { getMemberBookDetail } from '@/lib/services/progress/member-books';
import { BookDetailView } from '@/components/member/books/book-detail-view';

export const metadata: Metadata = {
  title: 'Book details — EMFSC Book Shelf',
  description:
    'View book details, summary, page count, and your reading history for this book.',
};

export default async function MemberBookDetailPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  let currentUser;
  try {
    currentUser = await requireTelegramSession();
  } catch {
    redirect('/telegram');
  }

  const { bookId } = await params;
  const detail = await getMemberBookDetail(currentUser.profile.id, bookId);

  if (detail.kind === 'not_placed') {
    redirect('/me');
  }

  if (detail.kind === 'not_found') {
    notFound();
  }

  return (
    <BookDetailView
      batchName={detail.batchName}
      paceGroupName={detail.paceGroupName}
      book={detail.book}
      tasks={detail.tasks}
    />
  );
}
