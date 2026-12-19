import { createFileRoute } from '@tanstack/react-router';
import { MemberLibrary } from '@/components/member/library';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/books/')({
  head: () =>
    headMeta(
      'My digital library',
      'Your lifetime reading library and book achievements.',
    ),
  component: MemberLibrary,
});
