'use client';

import { useActionState, useId, useRef, useState } from 'react';
import { Calendar, Clock, ShieldCheck } from 'lucide-react';

import { saveScheduleSettingsAction } from '@/actions/batch-settings';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  MultiWeekdayPicker,
  SingleWeekdayPicker,
} from '@/components/admin/settings/weekday-picker';
import {
  DEFAULT_ATTENDANCE_CLOSE_TIME,
  formatWeekdayList,
} from '@/lib/validations/batch-settings';

interface ScheduleSettingsCardProps {
  batchId: string;
  paceGroupId: string | null; // null for 'All pace groups' batch scope
  scopeLabel: string;
  initialReadingDays: number[];
  initialAttendanceDay: number;
  initialAttendanceTime: string;
  initialAttendanceCloseTime?: string;
  paceGroupCount?: number;
  role: 'super_admin' | 'batch_admin' | 'pace_admin';
  onDirtyChange?: (isDirty: boolean) => void;
  onSettingsSaved?: () => void;
}

export function ScheduleSettingsCard({
  batchId,
  paceGroupId,
  scopeLabel,
  initialReadingDays,
  initialAttendanceDay,
  initialAttendanceTime,
  initialAttendanceCloseTime = DEFAULT_ATTENDANCE_CLOSE_TIME,
  paceGroupCount = 0,
  role,
  onDirtyChange,
  onSettingsSaved,
}: ScheduleSettingsCardProps) {
  const timeInputId = useId();
  const closeTimeInputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedPropagationRef = useRef(false);

  const [selectedReadingDays, setSelectedReadingDays] =
    useState<number[]>(initialReadingDays);
  const [selectedAttendanceDay, setSelectedAttendanceDay] =
    useState<number>(initialAttendanceDay);
  const [selectedAttendanceTime, setSelectedAttendanceTime] = useState<string>(
    initialAttendanceTime,
  );
  const [selectedAttendanceCloseTime, setSelectedAttendanceCloseTime] =
    useState<string>(initialAttendanceCloseTime);
  const [showPropagateDialog, setShowPropagateDialog] = useState(false);

  const isGroupScope = paceGroupId !== null;
  const hasReadingDaysError = selectedReadingDays.length === 0;
  const hasAttendanceConflict = selectedReadingDays.includes(
    selectedAttendanceDay,
  );

  const handleReadingDayToggle = (day: number) => {
    const updated = selectedReadingDays.includes(day)
      ? selectedReadingDays.filter((d) => d !== day)
      : [...selectedReadingDays, day].sort((a, b) => a - b);

    setSelectedReadingDays(updated);
    onDirtyChange?.(true);
  };

  const handleAttendanceDayChange = (day: number) => {
    setSelectedAttendanceDay(day);
    onDirtyChange?.(true);
  };

  const handleAttendanceTimeChange = (time: string) => {
    setSelectedAttendanceTime(time);
    onDirtyChange?.(true);
  };

  const handleAttendanceCloseTimeChange = (time: string) => {
    setSelectedAttendanceCloseTime(time);
    onDirtyChange?.(true);
  };

  const [saveState, saveAction, isSaving] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      onDirtyChange?.(false);
      const res = await saveScheduleSettingsAction(null, formData);
      if (res?.ok) {
        onSettingsSaved?.();
      }
      return res;
    },
    null,
  );

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (hasReadingDaysError || hasAttendanceConflict) {
      event.preventDefault();
      return;
    }

    if (!isGroupScope && !confirmedPropagationRef.current) {
      event.preventDefault();
      setShowPropagateDialog(true);
      return;
    }

    confirmedPropagationRef.current = false;
  };

  const handleConfirmPropagation = () => {
    setShowPropagateDialog(false);
    confirmedPropagationRef.current = true;
    formRef.current?.requestSubmit();
  };

  const fieldErrors = saveState?.errors?.fieldErrors ?? {};

  return (
    <>
      <Card className="min-w-0 border-border bg-card">
        <CardHeader className="min-w-0 space-y-2 p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="min-w-0 break-words text-lg font-medium text-card-foreground">
              Reading cadence & schedule
            </CardTitle>
            <Badge variant={isGroupScope ? 'secondary' : 'outline'}>
              {isGroupScope ? 'This pace group' : 'All pace groups'}
            </Badge>
          </div>
          <p className="min-w-0 break-words text-xs text-muted-foreground">
            {isGroupScope
              ? `Updates only ${scopeLabel}. Past reading tasks and attendance records are unchanged.`
              : `Updates the batch schedule and propagates to ${paceGroupCount} active pace group(s). Past records are unchanged.`}
          </p>
        </CardHeader>

        <CardContent className="min-w-0 p-4 pt-0 sm:p-6 sm:pt-0">
          <form
            ref={formRef}
            action={saveAction}
            onSubmit={handleFormSubmit}
            className="space-y-6"
          >
            <input type="hidden" name="batchId" value={batchId} />
            {paceGroupId ? (
              <input type="hidden" name="paceGroupId" value={paceGroupId} />
            ) : null}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Reading days picker */}
              <div className="min-w-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-sm font-medium">Reading days</Label>
                  <span className="text-xs text-muted-foreground">
                    {selectedReadingDays.length}{' '}
                    {selectedReadingDays.length === 1 ? 'day' : 'days'} / week
                  </span>
                </div>
                <MultiWeekdayPicker
                  selectedDays={selectedReadingDays}
                  onToggleDay={handleReadingDayToggle}
                  error={
                    hasReadingDaysError
                      ? 'Select at least one reading day'
                      : fieldErrors.readingDays?.[0]
                  }
                />
                {selectedReadingDays.length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Selected: {formatWeekdayList(selectedReadingDays)}
                  </p>
                ) : null}
              </div>

              {/* Attendance day & time */}
              <div className="min-w-0 space-y-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2 text-sm font-medium">
                    <Calendar className="size-4 shrink-0 text-muted-foreground" />
                    Attendance day
                  </Label>
                  <SingleWeekdayPicker
                    selectedDay={selectedAttendanceDay}
                    onSelectDay={handleAttendanceDayChange}
                    conflictingDays={selectedReadingDays}
                    error={
                      hasAttendanceConflict
                        ? 'Attendance day cannot be one of the reading days'
                        : fieldErrors.attendanceDay?.[0]
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor={timeInputId}
                    className="flex items-center gap-2 text-sm font-medium"
                  >
                    <Clock className="size-4 shrink-0 text-muted-foreground" />
                    Attendance submission deadline
                  </Label>
                  <Input
                    id={timeInputId}
                    name="attendanceTime"
                    type="time"
                    value={selectedAttendanceTime}
                    onChange={(e) => handleAttendanceTimeChange(e.target.value)}
                    className="w-full sm:w-48"
                    required
                  />
                  {fieldErrors.attendanceTime?.[0] ? (
                    <p className="text-xs text-destructive">
                      {fieldErrors.attendanceTime[0]}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor={closeTimeInputId}
                    className="flex items-center gap-2 text-sm font-medium"
                  >
                    <Clock className="size-4 shrink-0 text-muted-foreground" />
                    Attendance close time (Africa/Addis_Ababa)
                  </Label>
                  <Input
                    id={closeTimeInputId}
                    name="attendanceCloseTime"
                    type="time"
                    value={selectedAttendanceCloseTime}
                    onChange={(e) =>
                      handleAttendanceCloseTimeChange(e.target.value)
                    }
                    className="w-full sm:w-48"
                    required
                  />
                  {fieldErrors.attendanceCloseTime?.[0] ? (
                    <p className="text-xs text-destructive">
                      {fieldErrors.attendanceCloseTime[0]}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {saveState?.ok ? (
              <p className="rounded-lg border border-border bg-muted px-4 py-2 text-sm text-foreground">
                {saveState.message ?? 'Schedule settings saved.'}
              </p>
            ) : null}

            {saveState?.errors?.formErrors?.length ? (
              <p className="rounded-lg border border-destructive bg-destructive/10 px-4 py-2 text-sm text-destructive">
                {saveState.errors.formErrors[0]}
              </p>
            ) : null}

            <div className="flex flex-col gap-4 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 break-words">
                  {role === 'pace_admin'
                    ? 'Edits apply only to your assigned pace group (latest change wins).'
                    : isGroupScope
                      ? 'Edits apply only to this pace group (latest change wins).'
                      : 'Saving updates the batch and propagates to every pace group in this batch.'}
                </span>
              </div>

              <Button
                type="submit"
                disabled={
                  isSaving || hasReadingDaysError || hasAttendanceConflict
                }
                className="w-full shrink-0 sm:w-auto"
              >
                {isSaving ? 'Saving…' : 'Save schedule'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <AlertDialog
        open={showPropagateDialog}
        onOpenChange={setShowPropagateDialog}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update all pace groups?</AlertDialogTitle>
            <AlertDialogDescription>
              Saving this batch schedule will update the reading days,
              attendance day, and attendance open/close times for all pace
              groups in this batch. Past reading tasks and attendance records
              will not be changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmPropagation}>
              Confirm and update all
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
