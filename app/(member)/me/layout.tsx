import { redirect } from 'next/navigation';

import { MemberNav } from '@/components/member/member-shell';
import { getCurrentUser } from '@/lib/auth/session';

function getProfileInitials(
  firstName: string | null,
  fatherName: string | null,
): string {
  const first = firstName?.trim().charAt(0) ?? '';
  const father = fatherName?.trim().charAt(0) ?? '';
  const combined = `${first}${father}`.toUpperCase();
  return combined || 'M';
}

async function MemberLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user || user.via !== 'telegram') redirect('/telegram');

  const userInitials = getProfileInitials(
    user.profile.firstName,
    user.profile.fatherName,
  );

  return (
    <div className="min-h-dvh bg-background">
      <MemberNav userInitials={userInitials} />
      <main className="mx-auto w-full max-w-lg px-4 pb-24 pt-6">
        {children}
      </main>
    </div>
  );
}

export default MemberLayout;
