import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { requireTelegramSession } from '@/lib/auth/authorize';
import { getMemberHomeState } from '@/lib/services/progress/member-home-state';
import { TodayView } from '@/components/member/today/today-view';

export const metadata: Metadata = {
  title: "Today's reading — EMFSC Book Shelf",
  description:
    "Today's assigned reading pages and completion status for your EMFSC pace group.",
  openGraph: {
    title: "Today's reading — EMFSC Book Shelf",
    description: "Today's assigned reading pages and completion status.",
  },
};

export default async function TodayPage() {
  let currentUser;
  try {
    currentUser = await requireTelegramSession();
  } catch {
    redirect('/telegram');
  }

  const state = await getMemberHomeState(currentUser.profile.id);
  return <TodayView state={state} />;
}
