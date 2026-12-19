import { createFileRoute } from '@tanstack/react-router';
import { MemberShell } from '@/components/member/shell';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace')({
  head: () =>
    headMeta(
      'Member workspace',
      'Your personal reading library, reflections and progress.',
    ),
  component: MemberShell,
});
