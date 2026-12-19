import { createFileRoute } from '@tanstack/react-router';
import { MemberReflections } from '@/components/member/reflections';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/reflections')({
  head: () =>
    headMeta(
      'My reflections',
      'Keep private notes and prepare weekly reflection reports.',
    ),
  component: MemberReflections,
});
