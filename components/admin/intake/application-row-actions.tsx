'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';

import { reviewApplicationAction } from '@/actions/application-review';
import { Button } from '@/components/ui/button';

export type ApplicationRowStatus =
  'pending' | 'approved' | 'active' | 'rejected';

export function ApplicationRowActions({
  status,
  name,
  applicationId,
}: {
  status: ApplicationRowStatus;
  name: string;
  applicationId: string;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (status === 'pending') {
    const review = (decision: 'approved' | 'rejected') => {
      startTransition(async () => {
        const result = await reviewApplicationAction({
          applicationId,
          decision,
        });

        if (result.ok) {
          toast.success(
            decision === 'approved' ? `${name} approved` : `${name} declined`,
          );
          router.refresh();
        } else {
          toast.error(
            result.errors.formErrors[0] ?? 'Could not update application',
          );
        }
      });
    };

    return (
      <div className="flex justify-end gap-2">
        <Button
          size="sm"
          disabled={isPending}
          onClick={() => review('approved')}
        >
          <Check className="size-4" />
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isPending}
          aria-label={`Decline ${name}`}
          onClick={() => review('rejected')}
        >
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <span className="text-xs text-muted-foreground">No action needed</span>
  );
}
