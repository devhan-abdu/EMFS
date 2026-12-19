import { createFileRoute } from '@tanstack/react-router';
import { MemberGroup } from '@/components/member/group';
import { headMeta } from '@/lib/curriculum/workspace-rules';
export const Route = createFileRoute('/member-workspace/group')({
  head: () =>
    headMeta(
      'My reading group',
      'Review sessions, group progress and pace-move requests.',
    ),
  component: MemberGroup,
});
