import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { requireSession } from '@/lib/auth/authorize';
import { getMemberHomeState } from '@/lib/services/progress/member-home-state';
import {
  ReflectionError,
  listMemberEligibleBooks,
} from '@/lib/services/reflections';
import { ReflectionForm } from '@/components/member/reflections/reflection-form';
import { PageHeader } from '@/components/shared/page-layout';
import { Card, CardContent } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'New Reflection — EMFSC Book Shelf',
  description: 'Write a reading reflection for your batch and pace group.',
};

export default async function NewReflectionPage() {
  let currentUser;
  try {
    currentUser = await requireSession();
  } catch {
    redirect('/signin?next=/me/reflections/new');
  }

  const state = await getMemberHomeState(currentUser.profile.id);

  if (state.kind === 'active_awaiting_placement') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={state.batchName}
          title="You are accepted into this batch. Your pace group will be assigned soon."
        />
        <Card className="card-soft">
          <CardContent className="p-6 text-sm text-muted-foreground">
            You are accepted into this batch. Your pace group will be assigned
            soon.
          </CardContent>
        </Card>
      </div>
    );
  }

  if (state.kind !== 'active_placed') {
    redirect('/me');
  }

  let eligibleBooks;
  try {
    eligibleBooks = await listMemberEligibleBooks(currentUser.profile.id);
  } catch (error) {
    if (error instanceof ReflectionError) {
      return (
        <div className="space-y-6">
          <PageHeader
            eyebrow={`${state.batchName} · ${state.paceGroupName}`}
            title="Write a reflection"
          />
          <Card className="card-soft">
            <CardContent className="p-6 text-sm text-muted-foreground">
              {error.message}
            </CardContent>
          </Card>
        </div>
      );
    }
    throw error;
  }

  return (
    <ReflectionForm
      books={eligibleBooks}
      batchName={state.batchName}
      paceGroupName={state.paceGroupName}
    />
  );
}
