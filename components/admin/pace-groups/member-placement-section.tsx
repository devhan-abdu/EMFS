'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Layers, Plus, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { autoPlaceMatchedMembersAction } from '@/actions/placement';
import { MemberPlacementFilters } from './member-placement-filters';
import { MemberRosterTable } from './member-roster-table';
import { PaceGroupFormDialog } from './pace-group-form-dialog';
import type { BatchRosterSummary } from '@/lib/services/pace-groups/placement';
import type { PaceGroupWithAdmins } from './types';

export function MemberPlacementSection({
  batchId,
  batchName,
  paceGroups,
  initialRoster,
  totalMemberCount,
  groupMemberCounts,
}: {
  batchId: string;
  batchName: string;
  paceGroups: PaceGroupWithAdmins[];
  initialRoster: BatchRosterSummary;
  totalMemberCount: number;
  groupMemberCounts: Record<string, number>;
}) {
  const router = useRouter();
  const [createGroupOpen, setCreateGroupOpen] = React.useState(false);

  const activeGroups = paceGroups.filter((g) => !g.archived);
  const members = initialRoster.members;
  const unplacedMembers = members.filter(
    (member) => member.placementStatus === 'unplaced',
  );
  const matchedMemberCount = unplacedMembers.filter((member) => {
    if (!member.pacePreference) return false;
    const requestedPace = Number(member.pacePreference);
    if (!Number.isInteger(requestedPace) || requestedPace <= 0) return false;
    const matches = activeGroups.filter(
      (group) =>
        requestedPace >= group.minPages && requestedPace <= group.maxPages,
    );
    return matches.length === 1;
  }).length;
  const customPaceCount = unplacedMembers.length - matchedMemberCount;
  const [autoPlaceState, autoPlaceAction, isAutoPlacing] = React.useActionState(
    async (_previousState: unknown, formData: FormData) => {
      return autoPlaceMatchedMembersAction({
        batchId: String(formData.get('batchId') ?? ''),
      });
    },
    null,
  );

  if (activeGroups.length === 0) {
    return (
      <div className="w-full min-w-0 space-y-6">
        <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col items-center gap-5 rounded-2xl border border-dashed border-border bg-surface-2 px-5 py-10 text-center sm:px-10 sm:py-12">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
            <Layers className="size-6" />
          </div>
          <div className="min-w-0 space-y-2">
            <p className="break-words font-display text-lg font-semibold text-foreground sm:text-xl">
              Create a pace group before placing members
            </p>
            <p className="mx-auto max-w-md break-words text-sm leading-relaxed text-muted-foreground">
              This batch currently has no active pace groups. You must create at
              least one pace group in {batchName} before members can be assigned
              or moved.
            </p>
          </div>
          <Button
            onClick={() => setCreateGroupOpen(true)}
            className="w-full gap-2 sm:w-auto"
          >
            <Plus className="size-4 shrink-0" />
            Create pace group
          </Button>
        </div>

        <PaceGroupFormDialog
          open={createGroupOpen}
          onOpenChange={setCreateGroupOpen}
          batchId={batchId}
          initial={null}
          onSuccess={() => {
            setCreateGroupOpen(false);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* ── Toolbar: status on the left, actions on the right ── */}
      <div className="min-w-0 rounded-xl border border-border bg-card p-4">
        <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge variant="secondary" className="shrink-0 font-normal">
                {unplacedMembers.length} unplaced
              </Badge>
              {matchedMemberCount > 0 && (
                <Badge variant="outline" className="shrink-0 font-normal">
                  {matchedMemberCount} matched
                </Badge>
              )}
            </div>
            {customPaceCount > 0 && (
              <p className="min-w-0 break-words text-xs text-muted-foreground">
                {customPaceCount} need{' '}
                {customPaceCount === 1 ? 'a custom' : 'custom'} group or manual
                placement
              </p>
            )}
          </div>

          <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:w-auto md:shrink-0 md:items-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-2 md:w-auto"
              onClick={() => setCreateGroupOpen(true)}
            >
              <Plus className="size-4 shrink-0" />
              New pace group
            </Button>
            <form action={autoPlaceAction} className="min-w-0">
              <input type="hidden" name="batchId" value={batchId} />
              <Button
                type="submit"
                size="sm"
                className="w-full gap-2 md:w-auto"
                disabled={matchedMemberCount === 0 || isAutoPlacing}
              >
                <Sparkles className="size-4 shrink-0" />
                <span className="truncate">
                  {isAutoPlacing
                    ? 'Placing…'
                    : `Auto-place matched (${matchedMemberCount})`}
                </span>
              </Button>
            </form>
          </div>
        </div>

        {autoPlaceState && (
          <p
            className={
              autoPlaceState.ok
                ? 'mt-3 min-w-0 break-words border-t border-border pt-3 text-xs text-muted-foreground'
                : 'mt-3 min-w-0 break-words border-t border-border pt-3 text-xs text-destructive'
            }
            role="status"
          >
            {autoPlaceState.ok
              ? `${autoPlaceState.data.placedCount} member${autoPlaceState.data.placedCount === 1 ? '' : 's'} placed. ${autoPlaceState.data.leftUnplaced} still need placement.`
              : (autoPlaceState.errors.formErrors[0] ??
                'Unable to auto-place matched members.')}
          </p>
        )}
      </div>

      {/* ── Filters ── */}
      <div className="min-w-0">
        <MemberPlacementFilters
          filteredCount={members.length}
          totalCount={totalMemberCount}
        />
      </div>

      {/* ── Roster: wide tables scroll inside this box, never the page ── */}
      <div className="w-full min-w-0 max-w-full overflow-x-auto">
        <MemberRosterTable
          batchId={batchId}
          members={members}
          paceGroups={activeGroups}
          groupMemberCounts={groupMemberCounts}
        />
      </div>

      <PaceGroupFormDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        batchId={batchId}
        initial={null}
        onSuccess={() => {
          setCreateGroupOpen(false);
          router.refresh();
        }}
      />
    </div>
  );
}
