'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  assignPaceMemberAction,
  autoAssignPaceMembersAction,
  bulkAssignPaceMembersAction,
  confirmPaceMemberRebalanceAction,
  previewPaceMemberRebalanceAction,
  type PaceMemberAssignmentActionState,
} from '@/actions/pace-member-assignment';
import type {
  PaceMemberAssignmentWorkspace,
  PaceMemberRebalancePreview,
} from '@/lib/services/pace-groups/pace-member-assignment';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type PaceGroupOption = { id: string; name: string };

function ActionMessage({ state }: { state: PaceMemberAssignmentActionState }) {
  if (!state) return null;
  const message = state.ok ? state.message : state.errors[0]?.message;
  if (!message) return null;
  return (
    <p
      className={
        state.ok
          ? 'w-full min-w-0 break-words text-sm text-muted-foreground'
          : 'w-full min-w-0 break-words text-sm text-destructive'
      }
      role="status"
    >
      {message}
    </p>
  );
}

function MemberAssignmentForm({
  batchId,
  paceGroupId,
  member,
  admins,
}: {
  batchId: string;
  paceGroupId: string;
  member: PaceMemberAssignmentWorkspace['members'][number];
  admins: PaceMemberAssignmentWorkspace['admins'];
}) {
  const [state, formAction, isPending] = useActionState(
    assignPaceMemberAction,
    null,
  );

  return (
    <form
      action={formAction}
      className="flex w-full min-w-0 flex-wrap items-center gap-2 md:w-80 md:justify-end"
    >
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="profileId" value={member.profileId} />
      <Select
        name="paceAdminProfileId"
        defaultValue={member.paceAdminProfileId ?? ''}
        required
      >
        <SelectTrigger
          aria-label={`Pace Admin for ${member.fullName}`}
          className="min-w-0 flex-1"
        >
          <SelectValue placeholder="Choose Pace Admin">
            <span className="block truncate">
              {admins.find(
                (admin) => admin.profileId === member.paceAdminProfileId,
              )?.fullName ?? 'Choose Pace Admin'}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {admins.map((admin) => (
            <SelectItem key={admin.profileId} value={admin.profileId}>
              <span className="break-words">{admin.fullName}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="submit"
        size="sm"
        className="shrink-0"
        disabled={isPending || admins.length === 0}
      >
        {isPending ? 'Saving…' : 'Save'}
      </Button>
      <ActionMessage state={state} />
    </form>
  );
}

function AutoAssignForm({
  batchId,
  paceGroupId,
  disabled,
}: {
  batchId: string;
  paceGroupId: string;
  disabled: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    autoAssignPaceMembersAction,
    null,
  );

  return (
    <form
      action={formAction}
      className="flex w-full min-w-0 flex-col items-stretch gap-2 sm:w-auto sm:items-end"
    >
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <Button
        type="submit"
        variant="secondary"
        className="w-full gap-2 sm:w-auto"
        disabled={disabled || isPending}
      >
        <Sparkles className="size-4 shrink-0" />
        {isPending ? 'Distributing…' : 'Auto-distribute unassigned'}
      </Button>
      <ActionMessage state={state} />
    </form>
  );
}

function BulkAssignForm({
  batchId,
  paceGroupId,
  admins,
  selectedProfileIds,
}: {
  batchId: string;
  paceGroupId: string;
  admins: PaceMemberAssignmentWorkspace['admins'];
  selectedProfileIds: string[];
}) {
  const [state, formAction, isPending] = useActionState(
    bulkAssignPaceMembersAction,
    null,
  );

  const [adminId, setAdminId] = useState<string>('');
  const selectedAdminName = admins.find(
    (admin) => admin.profileId === adminId,
  )?.fullName;

  return (
    <form action={formAction} className="flex min-w-0 flex-col gap-3">
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      {selectedProfileIds.map((profileId) => (
        <input
          key={profileId}
          type="hidden"
          name="profileIds"
          value={profileId}
        />
      ))}
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
        <Select
          name="paceAdminProfileId"
          value={adminId}
          onValueChange={(value) => setAdminId(value ?? '')}
          required
        >
          <SelectTrigger
            aria-label="Pace Admin for selected members"
            className="w-full min-w-0 sm:flex-1"
          >
            <SelectValue placeholder="Choose Pace Admin">
              <span className="block truncate">
                {selectedAdminName ?? 'Choose Pace Admin'}
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {admins.map((admin) => (
              <SelectItem key={admin.profileId} value={admin.profileId}>
                <span className="break-words">{admin.fullName}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="submit"
          className="w-full shrink-0 sm:w-auto"
          disabled={
            isPending ||
            selectedProfileIds.length === 0 ||
            admins.length === 0 ||
            !adminId
          }
        >
          {isPending
            ? 'Saving…'
            : `Assign ${selectedProfileIds.length} selected`}
        </Button>
      </div>
      <ActionMessage state={state} />
    </form>
  );
}

function RebalanceSection({
  batchId,
  paceGroupId,
  selectedProfileIds,
  memberNames,
  adminNames,
}: {
  batchId: string;
  paceGroupId: string;
  selectedProfileIds: string[];
  memberNames: Map<string, string>;
  adminNames: Map<string, string>;
}) {
  const [previewState, previewAction, isPreviewPending] = useActionState(
    previewPaceMemberRebalanceAction,
    null,
  );
  const [confirmState, confirmAction, isConfirmPending] = useActionState(
    confirmPaceMemberRebalanceAction,
    null,
  );
  const preview = previewState?.ok ? previewState.preview : undefined;

  return (
    <div className="min-w-0 space-y-4">
      <form action={previewAction} className="flex min-w-0 flex-col gap-2">
        <input type="hidden" name="batchId" value={batchId} />
        <input type="hidden" name="paceGroupId" value={paceGroupId} />
        {selectedProfileIds.map((profileId) => (
          <input
            key={profileId}
            type="hidden"
            name="profileIds"
            value={profileId}
          />
        ))}
        <Button
          type="submit"
          variant="outline"
          className="h-auto min-h-9 w-full whitespace-normal py-2 text-center sm:w-auto sm:self-start"
          disabled={isPreviewPending || selectedProfileIds.length === 0}
        >
          {isPreviewPending
            ? 'Preparing preview…'
            : 'Preview rebalance for selected assigned members'}
        </Button>
        <ActionMessage state={previewState} />
      </form>
      {preview && (
        <RebalancePreviewForm
          batchId={batchId}
          paceGroupId={paceGroupId}
          preview={preview}
          memberNames={memberNames}
          adminNames={adminNames}
          action={confirmAction}
          isPending={isConfirmPending}
        />
      )}
      <ActionMessage state={confirmState} />
    </div>
  );
}

function RebalancePreviewForm({
  batchId,
  paceGroupId,
  preview,
  memberNames,
  adminNames,
  action,
  isPending,
}: {
  batchId: string;
  paceGroupId: string;
  preview: PaceMemberRebalancePreview;
  memberNames: Map<string, string>;
  adminNames: Map<string, string>;
  action: (formData: FormData) => void;
  isPending: boolean;
}) {
  return (
    <form
      action={action}
      className="min-w-0 space-y-4 rounded-lg border border-border bg-muted/20 p-4"
    >
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input
        type="hidden"
        name="plan"
        value={JSON.stringify(preview.movements)}
      />
      <div className="min-w-0">
        <h4 className="text-sm font-medium">Proposed owner changes</h4>
        {preview.movements.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            These members are already balanced. No owner changes are proposed.
          </p>
        ) : (
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1 text-sm">
            {preview.movements.map((movement) => (
              <li
                key={movement.profileId}
                className="min-w-0 break-words rounded-md border border-border bg-background px-3 py-2"
              >
                <span className="font-medium">
                  {memberNames.get(movement.profileId) ?? 'Member'}
                </span>
                <span className="block text-muted-foreground sm:inline">
                  <span className="hidden sm:inline">: </span>
                  {adminNames.get(movement.fromPaceAdminProfileId) ??
                    'Pace Admin'}{' '}
                  →{' '}
                  {adminNames.get(movement.toPaceAdminProfileId) ??
                    'Pace Admin'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex min-w-0 flex-wrap gap-2 text-xs">
        {preview.resultingLoads.map((load) => (
          <span
            key={load.profileId}
            className="max-w-full break-words rounded-full border border-border bg-background px-3 py-1"
          >
            {adminNames.get(load.profileId) ?? 'Pace Admin'}: {load.memberCount}{' '}
            members
          </span>
        ))}
      </div>
      {preview.movements.some(
        (movement) =>
          movement.fromPaceAdminProfileId !== movement.toPaceAdminProfileId,
      ) && (
        <Button type="submit" className="w-full sm:w-auto" disabled={isPending}>
          {isPending ? 'Applying…' : 'Confirm rebalance'}
        </Button>
      )}
    </form>
  );
}

export function PaceMemberAssignmentPanel({
  batchId,
  groups,
  workspace,
  page,
}: {
  batchId: string;
  groups: PaceGroupOption[];
  workspace: PaceMemberAssignmentWorkspace | null;
  page: number;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  if (!workspace) {
    return (
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Pace Admin member assignments</CardTitle>
          <CardDescription>
            Add an active pace group before assigning members to Pace Admins.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const selectedAssignedIds = workspace.members
    .filter(
      (member) =>
        selectedIds.includes(member.profileId) &&
        member.paceAdminProfileId !== null,
    )
    .map((member) => member.profileId);
  const pageIds = workspace.members.map((member) => member.profileId);
  const allOnPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  const memberNames = new Map(
    workspace.members.map((member) => [member.profileId, member.fullName]),
  );
  const adminNames = new Map(
    workspace.admins.map((admin) => [admin.profileId, admin.fullName]),
  );

  return (
    <Card className="w-full min-w-0 max-w-full">
      <CardHeader className="min-w-0 space-y-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="break-words text-lg sm:text-xl">
            Pace Admin member assignments
          </CardTitle>
          <CardDescription className="max-w-prose text-sm leading-relaxed">
            Automatic assignments are balanced by current workload
          </CardDescription>
        </div>

        <div className="min-w-0 space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Pace group
          </p>
          <nav
            aria-label="Pace groups"
            className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin] sm:flex-wrap sm:overflow-visible"
          >
            {groups.map((group) => (
              <Link
                key={group.id}
                href={`/admin/b/${batchId}/members?assignmentGroupId=${group.id}`}
                title={group.name}
                className={
                  group.id === workspace.group.id
                    ? 'inline-flex max-w-[14rem] shrink-0 items-center rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-sm'
                    : 'inline-flex max-w-[14rem] shrink-0 items-center rounded-full border border-border bg-background px-4 py-1.5 text-sm text-foreground transition-colors hover:bg-accent'
                }
                aria-current={
                  group.id === workspace.group.id ? 'page' : undefined
                }
              >
                <span className="truncate">{group.name}</span>
              </Link>
            ))}
          </nav>
        </div>
      </CardHeader>

      <CardContent className="min-w-0 space-y-6">
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section
            aria-label="Pace Admin workloads"
            className="min-w-0 space-y-3 rounded-lg border border-border p-4"
          >
            <h3 className="text-sm font-medium">Pace Admin workloads</h3>
            {workspace.admins.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No Pace Admin is assigned to this group. Placed members will
                remain in the unassigned queue until an admin is added.
              </p>
            ) : (
              <ul className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {workspace.admins.map((admin) => (
                  <li
                    key={admin.profileId}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2"
                  >
                    <span className="min-w-0 break-words text-sm font-medium text-foreground">
                      {admin.fullName}
                    </span>
                    <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 px-2 text-xs font-semibold text-primary">
                      {admin.memberCount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex min-w-0 flex-col justify-between gap-4 rounded-lg border border-border bg-muted/20 p-4 sm:flex-row sm:items-center lg:flex-col lg:items-stretch">
            <div className="min-w-0">
              <h3 className="text-sm font-medium">Unassigned queue</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                <span className="text-2xl font-semibold text-foreground">
                  {workspace.unassignedCount}
                </span>{' '}
                placed member
                {workspace.unassignedCount === 1 ? '' : 's'} need an owner.
              </p>
            </div>
            <AutoAssignForm
              batchId={batchId}
              paceGroupId={workspace.group.id}
              disabled={
                workspace.unassignedCount === 0 || workspace.admins.length === 0
              }
            />
          </section>
        </div>

        <section className="min-w-0 space-y-3">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h3 className="font-medium">Placed members</h3>
              <p className="text-sm text-muted-foreground">
                Showing {workspace.members.length} of {workspace.total}. Select
                members to assign them together or preview a rebalance.
              </p>
            </div>
            {workspace.members.length > 0 && (
              <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm">
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-1.5">
                  <Checkbox
                    checked={allOnPageSelected}
                    onCheckedChange={(checked) =>
                      setSelectedIds((current) =>
                        checked === true
                          ? [...new Set([...current, ...pageIds])]
                          : current.filter((id) => !pageIds.includes(id)),
                      )
                    }
                    aria-label="Select all members on this page"
                  />
                  Select all on this page
                </label>
                {selectedIds.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds([])}
                  >
                    Clear selection ({selectedIds.length})
                  </Button>
                )}
              </div>
            )}
          </div>

          {workspace.members.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No placed members in this pace group yet.
            </p>
          ) : (
            <ul className="min-w-0 divide-y divide-border overflow-hidden rounded-lg border border-border">
              {workspace.members.map((member) => (
                <li
                  key={member.profileId}
                  className={
                    selectedIds.includes(member.profileId)
                      ? 'grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 bg-primary/5 p-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center'
                      : 'grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-3 p-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center'
                  }
                >
                  <Checkbox
                    className="mt-1 md:mt-0"
                    checked={selectedIds.includes(member.profileId)}
                    onCheckedChange={(checked) => {
                      setSelectedIds((current) =>
                        checked === true
                          ? [...new Set([...current, member.profileId])]
                          : current.filter((id) => id !== member.profileId),
                      );
                    }}
                    aria-label={`Select ${member.fullName}`}
                  />
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="min-w-0 break-words font-medium">
                        {member.fullName}
                      </p>
                      <span
                        className={
                          member.source
                            ? 'shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs capitalize text-muted-foreground'
                            : 'shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400'
                        }
                      >
                        {member.source
                          ? `${member.source} assignment`
                          : 'Unassigned'}
                      </span>
                    </div>
                    <p className="break-all text-sm text-muted-foreground">
                      {member.email}
                    </p>
                  </div>
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    <MemberAssignmentForm
                      key={`${member.profileId}:${member.paceAdminProfileId ?? 'none'}`}
                      batchId={batchId}
                      paceGroupId={workspace.group.id}
                      member={member}
                      admins={workspace.admins}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {workspace.totalPages > 1 && (
            <nav
              aria-label="Member assignment pages"
              className="flex min-w-0 items-center justify-between gap-4 text-sm"
            >
              <div className="min-w-0">
                {page > 1 && (
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={`/admin/b/${batchId}/members?assignmentGroupId=${workspace.group.id}&assignmentPage=${page - 1}`}
                  >
                    ← Previous
                  </Link>
                )}
              </div>
              <span className="shrink-0 text-muted-foreground">
                Page {page} of {workspace.totalPages}
              </span>
              <div className="min-w-0 text-right">
                {page < workspace.totalPages && (
                  <Link
                    className="text-primary underline-offset-4 hover:underline"
                    href={`/admin/b/${batchId}/members?assignmentGroupId=${workspace.group.id}&assignmentPage=${page + 1}`}
                  >
                    Next →
                  </Link>
                )}
              </div>
            </nav>
          )}
        </section>

        {/* ── Bulk actions ── */}
        <section className="min-w-0 space-y-4 border-t border-border pt-6">
          <div className="min-w-0">
            <h3 className="font-medium">Bulk assignment</h3>
            <p className="text-sm text-muted-foreground">
              {selectedIds.length} selected
            </p>
          </div>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <div className="min-w-0 space-y-2 rounded-lg border border-border p-4">
              <h4 className="text-sm font-medium">Assign to one Pace Admin</h4>
              <BulkAssignForm
                batchId={batchId}
                paceGroupId={workspace.group.id}
                admins={workspace.admins}
                selectedProfileIds={selectedIds}
              />
            </div>
            <div className="min-w-0 space-y-2 rounded-lg border border-border p-4">
              <h4 className="text-sm font-medium">Rebalance</h4>
              <RebalanceSection
                batchId={batchId}
                paceGroupId={workspace.group.id}
                selectedProfileIds={selectedAssignedIds}
                memberNames={memberNames}
                adminNames={adminNames}
              />
            </div>
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
