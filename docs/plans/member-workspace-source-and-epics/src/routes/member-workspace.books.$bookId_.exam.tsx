import { createFileRoute } from '@tanstack/react-router';
import { MemberExam } from '@/components/member/exam';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/books/$bookId_/exam')({
  head: () =>
    headMeta(
      'Member book exam',
      'Complete the end-of-book check and view your result.',
    ),
  component: Page,
});
function Page() {
  const { bookId } = Route.useParams();
  return <MemberExam bookId={bookId} />;
}
