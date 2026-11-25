import { redirect } from 'next/navigation';

import { getCurrentUser } from '@/lib/auth/session';
import { getBatchForApplication } from '@/lib/services/batches/get-batch-for-application';
import { buildTelegramMiniAppUrl } from '@/lib/telegram/mini-app-links';

import { TgBootstrap } from '@/components/telegram/tg-bootstrap';
import { JoinWaitlistButton } from '@/components/member/join-waitlist-button';
import { ApplicationForm } from '@/components/member/application-form';

export default async function TgApplyPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  const user = await getCurrentUser();
  const returnTo = `/telegram/batches/${batchId}/apply`;

  if (!user || user.via !== 'telegram') {
    return (
      <TgBootstrap
        miniAppUrl={buildTelegramMiniAppUrl(
          process.env.TELEGRAM_MINI_APP_URL,
          `apply_${batchId}`,
        )}
        returnTo={returnTo}
      />
    );
  }

  const { batch, paceGroups, existingMembership } =
    await getBatchForApplication(batchId, user.profile.id);

  if (!batch) {
    return <p className="text-sm">Batch not found.</p>;
  }

  if (existingMembership) {
    redirect('/me');
  }

  if (!batch.registrationOpen) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl">Registration is closed</h1>
        <JoinWaitlistButton batchId={batch.id} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">{batch.name}</p>
        <h1 className="text-2xl">Apply to join</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose your preferred reading pace and provide your details.
        </p>
      </div>

      <ApplicationForm
        batchId={batch.id}
        paceGroups={paceGroups}
        defaults={{
          firstName: user.profile.firstName ?? '',
          fatherName: user.profile.fatherName ?? '',
        }}
      />
    </div>
  );
}
