import { createFileRoute } from '@tanstack/react-router';
import { MemberBookDetail } from '@/components/member/book-detail';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/books/$bookId')({
  head: () =>
    headMeta(
      'My book journal',
      'Personal reflections and marks for a book in your library.',
    ),
  component: Page,
});
function Page() {
  const { bookId } = Route.useParams();
  return <MemberBookDetail bookId={bookId} />;
}
