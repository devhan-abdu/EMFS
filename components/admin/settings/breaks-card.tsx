'use client';

import { useActionState, useId, useState } from 'react';
import { CalendarOff, Lock, Plus, Trash2 } from 'lucide-react';

import {
  createBatchBreakAction,
  deleteBatchBreakAction,
} from '@/actions/batch-settings';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { BatchBreakWithScope } from '@/lib/services/batches/breaks';

interface BreaksCardProps {
  batchId: string;
  activeScopeId: string; // 'all' or paceGroupId
  scopeLabel: string;
  paceGroups: { id: string; name: string }[];
  breaks: BatchBreakWithScope[];
  role: 'super_admin' | 'batch_admin' | 'pace_admin';
  onBreakCreated?: () => void;
  onBreakDeleted?: () => void;
}

export function BreaksCard({
  batchId,
  activeScopeId,
  scopeLabel,
  paceGroups,
  breaks,
  role,
  onBreakCreated,
  onBreakDeleted,
}: BreaksCardProps) {
  const formId = useId();

  const isPaceAdmin = role === 'pace_admin';
  const initialScope = activeScopeId === 'all' ? '' : activeScopeId;

  const [breakScope, setBreakScope] = useState<string>(initialScope);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);

  const [createState, createAction, isCreating] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      const res = await createBatchBreakAction(null, formData);
      if (res?.ok) {
        setTitle('');
        setStartDate('');
        setEndDate('');
        setIsAddFormOpen(false);
        onBreakCreated?.();
      }
      return res;
    },
    null,
  );

  const [deleteState, deleteAction, isDeleting] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      const res = await deleteBatchBreakAction(null, formData);
      if (res?.ok) {
        onBreakDeleted?.();
      }
      return res;
    },
    null,
  );

  const calculateDuration = (start: string, end: string): number | null => {
    if (!start || !end) return null;
    const s = new Date(start);
    const e = new Date(end);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) {
      return null;
    }
    const diffTime = e.getTime() - s.getTime();
    return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
  };

  const duration = calculateDuration(startDate, endDate);

  const filteredBreaks = breaks.filter((b) => {
    if (activeScopeId === 'all') return true;
    return b.paceGroupId === null || b.paceGroupId === activeScopeId;
  });

  return (
    <Card className="min-w-0 border-border bg-card">
      <CardHeader className="flex min-w-0 flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0 space-y-2">
          <CardTitle className="text-lg font-medium text-card-foreground">
            Scheduled breaks
          </CardTitle>
          <p className="min-w-0 break-words text-xs text-muted-foreground">
            {activeScopeId === 'all'
              ? 'Pauses across the whole batch and specific pace groups.'
              : `Pauses applying to ${scopeLabel} (including whole-batch pauses).`}
          </p>
        </div>

        <Button
          type="button"
          variant={isAddFormOpen ? 'outline' : 'default'}
          size="sm"
          onClick={() => setIsAddFormOpen((prev) => !prev)}
          className="w-full shrink-0 gap-2 sm:w-auto"
        >
          <Plus className="size-4" />
          {isAddFormOpen ? 'Cancel' : 'Schedule break'}
        </Button>
      </CardHeader>

      <CardContent className="min-w-0 space-y-6 p-4 pt-0 sm:p-6 sm:pt-0">
        {isAddFormOpen ? (
          <form
            action={createAction}
            className="space-y-4 rounded-xl border border-border bg-surface-container p-4"
          >
            <input type="hidden" name="batchId" value={batchId} />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-2 sm:col-span-2">
                <Label htmlFor={`${formId}-title`}>Break name / reason</Label>
                <Input
                  id={`${formId}-title`}
                  name="title"
                  placeholder="e.g. Holiday pause, Catch-up break"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-scope`}>Scope</Label>
                {isPaceAdmin ? (
                  <>
                    <input
                      type="hidden"
                      name="paceGroupId"
                      value={activeScopeId}
                    />
                    <Input
                      id={`${formId}-scope`}
                      value={scopeLabel}
                      disabled
                      className="bg-muted text-muted-foreground"
                    />
                  </>
                ) : (
                  <select
                    id={`${formId}-scope`}
                    name="paceGroupId"
                    value={breakScope}
                    onChange={(e) => setBreakScope(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-card px-4 py-2 text-sm text-foreground transition-colors focus-visible:border-ring focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Whole batch</option>
                    {paceGroups.map((pg) => (
                      <option key={pg.id} value={pg.id}>
                        {pg.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <Label className="text-muted-foreground">Duration</Label>
                <div className="flex h-10 items-center rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground">
                  {duration !== null
                    ? `${duration} ${duration === 1 ? 'day' : 'days'}`
                    : '—'}
                </div>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-startDate`}>Start date</Label>
                <Input
                  id={`${formId}-startDate`}
                  name="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-endDate`}>
                  End date (inclusive)
                </Label>
                <Input
                  id={`${formId}-endDate`}
                  name="endDate"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  min={startDate || undefined}
                  required
                />
              </div>
            </div>

            {createState?.errors?.formErrors?.length ? (
              <p className="text-sm text-destructive">
                {createState.errors.formErrors[0]}
              </p>
            ) : null}

            {createState?.errors?.fieldErrors?.endDate?.length ? (
              <p className="text-sm text-destructive">
                {createState.errors.fieldErrors.endDate[0]}
              </p>
            ) : null}

            {createState?.errors?.fieldErrors?.paceGroupId?.length ? (
              <p className="text-sm text-destructive">
                {createState.errors.fieldErrors.paceGroupId[0]}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAddFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isCreating}>
                {isCreating ? 'Saving…' : 'Add break'}
              </Button>
            </div>
          </form>
        ) : null}

        {createState?.ok ? (
          <p className="rounded-lg border border-border bg-muted px-4 py-2 text-sm text-foreground">
            {createState.message}
          </p>
        ) : null}

        {deleteState?.ok ? (
          <p className="rounded-lg border border-border bg-muted px-4 py-2 text-sm text-foreground">
            {deleteState.message}
          </p>
        ) : null}

        {deleteState?.errors?.formErrors?.length ? (
          <p className="rounded-lg border border-destructive bg-destructive/10 px-4 py-2 text-sm text-destructive">
            {deleteState.errors.formErrors[0]}
          </p>
        ) : null}

        {filteredBreaks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
            <CalendarOff className="size-10 text-muted-foreground" />
            <h4 className="mt-4 text-sm font-medium text-foreground">
              No breaks scheduled
            </h4>
            <p className="mt-2 text-xs text-muted-foreground">
              Reading will progress uninterrupted on standard scheduled days.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredBreaks.map((b) => {
              const isWholeBatch = b.paceGroupId === null;
              const daysDuration = calculateDuration(b.startDate, b.endDate);
              const isReadOnly =
                (activeScopeId !== 'all' || isPaceAdmin) && isWholeBatch;

              return (
                <div
                  key={b.id}
                  className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-container p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 break-words font-medium text-foreground">
                        {b.title}
                      </span>
                      {isWholeBatch ? (
                        <Badge variant="outline">Whole batch</Badge>
                      ) : (
                        <Badge variant="secondary" className="break-words">
                          {b.paceGroupName}
                        </Badge>
                      )}
                      {isReadOnly ? (
                        <Badge
                          variant="outline"
                          className="flex items-center gap-2 text-muted-foreground"
                        >
                          <Lock className="size-3" />
                          Read-only
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {b.startDate} to {b.endDate}
                      {daysDuration !== null
                        ? ` · ${daysDuration} ${daysDuration === 1 ? 'day' : 'days'}`
                        : ''}
                    </p>
                  </div>

                  {!isReadOnly ? (
                    <form
                      action={deleteAction}
                      className="self-end sm:self-center"
                    >
                      <input type="hidden" name="breakId" value={b.id} />
                      <input type="hidden" name="batchId" value={batchId} />
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        disabled={isDeleting}
                        aria-label={`Delete ${b.title}`}
                        className="gap-2 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                        <span className="text-xs">Delete</span>
                      </Button>
                    </form>
                  ) : (
                    <div className="text-xs text-muted-foreground italic sm:self-center">
                      Inherited from batch
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
