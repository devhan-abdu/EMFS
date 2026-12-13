'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

import {
  mapDiscoveredTopicAction,
  type TelegramActionState,
} from '@/actions/telegram';
import { PaceGroupFormDialog } from '@/components/admin/pace-groups/pace-group-form-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const initialState: TelegramActionState = null;

export function TelegramTopicMappingForm({
  batchId,
  discoveryId,
  messageThreadId,
  topicName,
  paceGroups,
}: {
  batchId: string;
  discoveryId: string;
  messageThreadId: number;
  topicName: string | null;
  paceGroups: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [createPaceGroupOpen, setCreatePaceGroupOpen] = useState(false);
  const [selectedPaceGroupId, setSelectedPaceGroupId] = useState<string>(
    paceGroups[0]?.id ?? '',
  );
  const [state, formAction, isPending] = useActionState(
    mapDiscoveredTopicAction,
    initialState,
  );

  useEffect(() => {
    if (state?.ok) {
      if (state.message) {
        toast.success(state.message);
      }
      router.refresh();
    }
  }, [state, router]);

  const effectivePaceGroupId = paceGroups.some(
    (g) => g.id === selectedPaceGroupId,
  )
    ? selectedPaceGroupId
    : (paceGroups[0]?.id ?? '');
  const selectedPaceGroup = paceGroups.find(
    (g) => g.id === effectivePaceGroupId,
  );
  const errorMessage =
    !state?.ok && state?.errors
      ? (state.errors.formErrors[0] ??
        state.errors.fieldErrors.paceGroupId?.[0])
      : undefined;

  return (
    <>
      <form
        action={formAction}
        className="space-y-4 rounded-xl border border-border bg-card p-4"
      >
        <input type="hidden" name="batchId" value={batchId} />
        <input type="hidden" name="discoveryId" value={discoveryId} />

        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">
              {topicName ?? `Telegram topic #${messageThreadId}`}
            </p>
            <Badge variant="secondary">#{messageThreadId}</Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setCreatePaceGroupOpen(true)}
          >
            <Plus className="size-4" />
            Create topic
          </Button>
        </div>

        <div className="border-t border-border pt-4">
          {paceGroups.length > 0 ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor={`pace-group-${discoveryId}`}>
                  EMFS pace group
                </Label>
                <Select
                  name="paceGroupId"
                  value={effectivePaceGroupId}
                  onValueChange={(value) => {
                    if (value) setSelectedPaceGroupId(value);
                  }}
                >
                  <SelectTrigger
                    id={`pace-group-${discoveryId}`}
                    className="w-full"
                  >
                    <SelectValue placeholder="Choose a pace group">
                      {selectedPaceGroup?.name ?? 'Choose a pace group'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {paceGroups.map((paceGroup) => (
                      <SelectItem key={paceGroup.id} value={paceGroup.id}>
                        {paceGroup.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="submit"
                disabled={isPending || !effectivePaceGroupId}
                className="sm:shrink-0"
              >
                {isPending ? 'Mapping...' : 'Map topic'}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No unmapped pace groups are available. Use Create topic above to
              create a new pace group for this topic.
            </p>
          )}
        </div>

        {state?.ok && state.message ? (
          <p role="status" className="text-sm text-muted-foreground">
            {state.message}
          </p>
        ) : null}
        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
      </form>
      <PaceGroupFormDialog
        open={createPaceGroupOpen}
        onOpenChange={setCreatePaceGroupOpen}
        batchId={batchId}
        initial={null}
        discovery={{ id: discoveryId, topicName, messageThreadId }}
        onSuccess={() => {
          setCreatePaceGroupOpen(false);
          router.refresh();
        }}
      />
    </>
  );
}
