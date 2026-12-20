import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { requireTelegramSession } from '@/lib/auth/authorize';
import { getMemberBookshelf } from '@/lib/services/progress/member-books';
import { BookShelfView } from '@/components/member/books/book-shelf-view';

export const metadata: Metadata = {
  title: 'Library & shelf — EMFSC Book Shelf',
  description:
    'Browse your active, completed, and upcoming reading books in your EMFSC batch.',
  openGraph: {
    title: 'Library & shelf — EMFSC Book Shelf',
    description: 'Active, completed, and upcoming books for your pace group.',
  },
};

export default async function MemberBooksPage() {
  let currentUser;
  try {
    currentUser = await requireTelegramSession();
  } catch {
    redirect('/telegram');
  }

  const shelf = await getMemberBookshelf(currentUser.profile.id);
  if (shelf.kind !== 'ready') {
    redirect('/me');
  }

  return (
    <BookShelfView
      batchName={shelf.batchName}
      paceGroupName={shelf.paceGroupName}
      active={shelf.active}
      completed={shelf.completed}
      upcoming={shelf.upcoming}
    />
  );
}
