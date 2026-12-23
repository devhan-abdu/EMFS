import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { requireSession } from '@/lib/auth/authorize';
import { getMemberHomeState } from '@/lib/services/progress/member-home-state';
import {
  listMemberReflectionBookOptions,
  listMemberReflections,
} from '@/lib/services/reflections';
import { reflectionHistoryQuerySchema } from '@/lib/validations/reflections';
import { ReflectionHistory } from '@/components/member/reflections/reflection-history';
import { PageHeader } from '@/components/shared/page-layout';
import { Card, CardContent } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Reflections — EMFSC Book Shelf',
  description: 'Your personal reading journal and saved reflections.',
  openGraph: {
    title: 'Reflections — EMFSC Book Shelf',
    description: 'Your personal reading journal and saved reflections.',
  },
};

export default async function ReflectionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    visibility?: string;
    bookId?: string;
    page?: string;
    limit?: string;
  }>;
}) {
  let currentUser;
  try {
    currentUser = await requireSession();
  } catch {
    redirect('/signin?next=/me/reflections');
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

  const resolvedParams = await searchParams;
  const parsedQuery = reflectionHistoryQuerySchema.safeParse(resolvedParams);
  const query = parsedQuery.success
    ? parsedQuery.data
    : reflectionHistoryQuerySchema.parse({});

  const [history, bookOptions] = await Promise.all([
    listMemberReflections(currentUser.profile.id, query),
    listMemberReflectionBookOptions(currentUser.profile.id),
  ]);

  return (
    <ReflectionHistory
      batchName={state.batchName}
      paceGroupName={state.paceGroupName}
      history={history}
      books={bookOptions}
      activeVisibility={query.visibility}
      activeBookId={query.bookId}
    />
  );
}
