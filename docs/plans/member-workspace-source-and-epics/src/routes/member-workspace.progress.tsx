import { createFileRoute } from '@tanstack/react-router';
import { MemberProgress } from '@/components/member/progress';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/progress')({
  head: () =>
    headMeta(
      'My reading progress',
      'Follow reading consistency and compare progress with group averages.',
    ),
  component: MemberProgress,
});
