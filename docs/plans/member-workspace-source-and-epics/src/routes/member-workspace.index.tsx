import { createFileRoute } from '@tanstack/react-router';
import { MemberOverview } from '@/components/member/overview';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/')({
  head: () =>
    headMeta(
      'My reading journey',
      'Track your current reading, completed books and weekly reflections.',
    ),
  component: MemberOverview,
});
