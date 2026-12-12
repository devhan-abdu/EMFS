'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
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
        state.ok ? 'text-sm text-muted-foreground' : 'text-sm text-destructive'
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
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input type="hidden" name="profileId" value={member.profileId} />
      <Select
        name="paceAdminProfileId"
        defaultValue={member.paceAdminProfileId ?? ''}
        required
      >
        <SelectTrigger aria-label={`Pace Admin for ${member.fullName}`}>
          <SelectValue placeholder="Choose Pace Admin" />
        </SelectTrigger>
        <SelectContent>
          {admins.map((admin) => (
            <SelectItem key={admin.profileId} value={admin.profileId}>
              {admin.fullName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="submit"
        size="sm"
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
    <form action={formAction} className="flex flex-wrap items-center gap-4">
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <Button
        type="submit"
        variant="secondary"
        disabled={disabled || isPending}
      >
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

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-4">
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
      <Select name="paceAdminProfileId" required>
        <SelectTrigger aria-label="Pace Admin for selected members">
          <SelectValue placeholder="Choose Pace Admin" />
        </SelectTrigger>
        <SelectContent>
          {admins.map((admin) => (
            <SelectItem key={admin.profileId} value={admin.profileId}>
              {admin.fullName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="submit"
        disabled={
          isPending || selectedProfileIds.length === 0 || admins.length === 0
        }
      >
        {isPending ? 'Saving…' : `Assign ${selectedProfileIds.length} selected`}
      </Button>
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
    <div className="space-y-4">
      <form
        action={previewAction}
        className="flex flex-wrap items-center gap-4"
      >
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
          disabled={isPreviewPending || selectedProfileIds.length === 0}
        >
          {isPreviewPending
            ? 'Preparing preview…'
            : 'Preview selected automatic assignments'}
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
      className="space-y-4 rounded-lg border border-border p-4"
    >
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceGroupId" value={paceGroupId} />
      <input
        type="hidden"
        name="plan"
        value={JSON.stringify(preview.movements)}
      />
      <div>
        <h3 className="font-medium">Proposed automatic-owner changes</h3>
        {preview.movements.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            These members are already balanced. No owner changes are proposed.
          </p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {preview.movements.map((movement) => (
              <li key={movement.profileId}>
                {memberNames.get(movement.profileId) ?? 'Member'}:{' '}
                {adminNames.get(movement.fromPaceAdminProfileId) ??
                  'Pace Admin'}{' '}
                →{' '}
                {adminNames.get(movement.toPaceAdminProfileId) ?? 'Pace Admin'}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {preview.resultingLoads.map((load) => (
          <span key={load.profileId}>
            {adminNames.get(load.profileId) ?? 'Pace Admin'}: {load.memberCount}{' '}
            members
          </span>
        ))}
      </div>
      {preview.movements.some(
        (movement) =>
          movement.fromPaceAdminProfileId !== movement.toPaceAdminProfileId,
      ) && (
        <Button type="submit" disabled={isPending}>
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
      <Card>
        <CardHeader>
          <CardTitle>Pace Admin member assignments</CardTitle>
          <CardDescription>
            Add an active pace group before assigning members to Pace Admins.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const selectedAutomaticIds = workspace.members
    .filter(
      (member) =>
        selectedIds.includes(member.profileId) && member.source === 'automatic',
    )
    .map((member) => member.profileId);
  const memberNames = new Map(
    workspace.members.map((member) => [member.profileId, member.fullName]),
  );
  const adminNames = new Map(
    workspace.admins.map((admin) => [admin.profileId, admin.fullName]),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pace Admin member assignments</CardTitle>
        <CardDescription>
          Assign placed members to their group’s Pace Admins. Automatic
          assignments are balanced by current workload; manual assignments stay
          pinned until changed here.
        </CardDescription>
        <nav aria-label="Pace groups" className="flex flex-wrap gap-2 pt-2">
          {groups.map((group) => (
            <Link
              key={group.id}
              href={`/admin/b/${batchId}/members?assignmentGroupId=${group.id}`}
              className={
                group.id === workspace.group.id
                  ? 'rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground'
                  : 'rounded-md border border-border px-4 py-2 text-sm text-foreground hover:bg-accent'
              }
              aria-current={
                group.id === workspace.group.id ? 'page' : undefined
              }
            >
              {group.name}
            </Link>
          ))}
        </nav>
      </CardHeader>
      <CardContent className="space-y-6">
        <section aria-label="Pace Admin workloads" className="space-y-2">
          <h3 className="font-medium">Workload by Pace Admin</h3>
          {workspace.admins.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No Pace Admin is assigned to this group. Placed members will
              remain in the unassigned queue until an admin is added.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {workspace.admins.map((admin) => (
                <li
                  key={admin.profileId}
                  className="rounded-lg border border-border p-4 text-sm"
                >
                  <p className="font-medium">{admin.fullName}</p>
                  <p className="text-muted-foreground">{admin.email}</p>
                  <p className="mt-2">
                    {admin.memberCount} active member
                    {admin.memberCount === 1 ? '' : 's'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4 rounded-lg border border-border p-4">
          <div>
            <h3 className="font-medium">Unassigned queue</h3>
            <p className="text-sm text-muted-foreground">
              {workspace.unassignedCount} placed member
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

        <section className="space-y-4">
          <div>
            <h3 className="font-medium">Placed members</h3>
            <p className="text-sm text-muted-foreground">
              Showing {workspace.members.length} of {workspace.total}. Select
              members to assign them together or preview a rebalance.
            </p>
          </div>
          {workspace.members.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No placed members in this pace group yet.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {workspace.members.map((member) => (
                <li
                  key={member.profileId}
                  className="flex flex-wrap items-center gap-4 p-4"
                >
                  <Checkbox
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
                  <div className="min-w-48 flex-1">
                    <p className="font-medium">{member.fullName}</p>
                    <p className="text-sm text-muted-foreground">
                      {member.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {member.source
                        ? `${member.source} assignment`
                        : 'Unassigned'}
                    </p>
                  </div>
                  <MemberAssignmentForm
                    batchId={batchId}
                    paceGroupId={workspace.group.id}
                    member={member}
                    admins={workspace.admins}
                  />
                </li>
              ))}
            </ul>
          )}
          {workspace.totalPages > 1 && (
            <nav aria-label="Member assignment pages" className="flex gap-4">
              {page > 1 && (
                <Link
                  className="text-sm text-primary underline-offset-4 hover:underline"
                  href={`/admin/b/${batchId}/members?assignmentGroupId=${workspace.group.id}&assignmentPage=${page - 1}`}
                >
                  Previous page
                </Link>
              )}
              {page < workspace.totalPages && (
                <Link
                  className="text-sm text-primary underline-offset-4 hover:underline"
                  href={`/admin/b/${batchId}/members?assignmentGroupId=${workspace.group.id}&assignmentPage=${page + 1}`}
                >
                  Next page
                </Link>
              )}
            </nav>
          )}
        </section>

        <section className="space-y-4 border-t border-border pt-6">
          <h3 className="font-medium">Bulk assignment</h3>
          <BulkAssignForm
            batchId={batchId}
            paceGroupId={workspace.group.id}
            admins={workspace.admins}
            selectedProfileIds={selectedIds}
          />
          <RebalanceSection
            batchId={batchId}
            paceGroupId={workspace.group.id}
            selectedProfileIds={selectedAutomaticIds}
            memberNames={memberNames}
            adminNames={adminNames}
          />
        </section>
      </CardContent>
    </Card>
  );
}
