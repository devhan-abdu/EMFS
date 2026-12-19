import { createFileRoute } from '@tanstack/react-router';
import { MemberToday } from '@/components/member/today';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/today')({
  head: () =>
    headMeta(
      'Today’s member reading',
      'Open your daily task and mark your reading complete.',
    ),
  component: MemberToday,
});
