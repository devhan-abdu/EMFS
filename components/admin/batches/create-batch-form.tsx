'use client';

import { useActionState, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronsUpDown, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';

import {
  createBatchAction,
  updateBatchAction,
  type CreateBatchActionState,
} from '@/actions/batch';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import {
  MultiWeekdayPicker,
  SingleWeekdayPicker,
} from '@/components/admin/settings/weekday-picker';
import {
  DEFAULT_ATTENDANCE_DAY,
  DEFAULT_ATTENDANCE_TIME,
  DEFAULT_READING_DAYS,
  formatWeekdayList,
} from '@/lib/validations/batch-settings';
import { BatchDetail } from '@/lib/validations/batch';
import type { TelegramTopicSyncMode } from '@/db/schema/telegram-topic-sync-mode';

export type AdminOption = {
  profileId: string;
  displayName: string;
  email: string;
  previouslyAssigned: boolean;
};

const initialState: CreateBatchActionState = null;

export function CreateBatchForm({
  admins,
  initialData,
}: {
  admins: AdminOption[];
  initialData: BatchDetail | null;
}) {
  const isEditing = Boolean(initialData?.id);
  const [state, formAction, isPending] = useActionState(
    initialData?.id ? updateBatchAction : createBatchAction,
    initialState,
  );

  const router = useRouter();

  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialData?.admins?.map((a) => a.profileId) ?? [],
  );
  const [selectedReadingDays, setSelectedReadingDays] = useState<number[]>(
    initialData?.readingDays ?? [...DEFAULT_READING_DAYS],
  );
  const [selectedAttendanceDay, setSelectedAttendanceDay] = useState<number>(
    initialData?.attendanceDay ?? DEFAULT_ATTENDANCE_DAY,
  );
  const [selectedAttendanceTime, setSelectedAttendanceTime] = useState<string>(
    initialData?.attendanceTime ?? DEFAULT_ATTENDANCE_TIME,
  );
  const [telegramTopicSyncMode, setTelegramTopicSyncMode] = useState<
    TelegramTopicSyncMode | ''
  >(initialData?.telegramTopicSyncMode ?? '');
  const [pickerOpen, setPickerOpen] = useState(false);

  const hasReadingDaysError = selectedReadingDays.length === 0;
  const hasAttendanceConflict = selectedReadingDays.includes(
    selectedAttendanceDay,
  );

  function toggleReadingDay(day: number) {
    setSelectedReadingDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  }
  const fieldErrors = state?.errors?.fieldErrors ?? {};
  const formattedDefaultDate = initialData?.startDate
    ? new Date(initialData.startDate).toISOString().split('T')[0]
    : undefined;

  useEffect(() => {
    if (state?.ok && state.data?.batch?.id) {
      toast.success(
        isEditing ? 'Batch updated successfully' : 'Batch created successfully',
      );
      router.push(`/admin/b/${state.data.batch.id}`);
    }
  }, [state, router, isEditing]);

  const selectedAdmins = selectedIds.map((id) => {
    const matchedOption = admins.find((a) => a.profileId === id);
    if (matchedOption) return matchedOption;

    const matchedInitial = initialData?.admins?.find((a) => a.profileId === id);
    return {
      profileId: id,
      displayName: matchedInitial?.name ?? 'Admin',
      email: '',
      previouslyAssigned: true,
    };
  });
  const suggested = admins.filter((a) => a.previouslyAssigned);
  const others = admins.filter((a) => !a.previouslyAssigned);

  function toggleAdmin(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      return [...prev, id];
    });
  }

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card className="card-soft">
          <CardHeader>
            <CardTitle className="font-display text-xl">
              {isEditing ? 'Edit Batch' : 'Batch details'}
            </CardTitle>
            <CardDescription>Members will see the Information</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {initialData?.id && (
              <input type="hidden" name="id" value={initialData.id} />
            )}
            <div className="space-y-2">
              <Label htmlFor="name">Batch name</Label>
              <Input
                id="name"
                name="name"
                placeholder="Batch 05 — Spring Circle"
                defaultValue={initialData?.name ?? state?.fields?.name ?? ''}
              />
              <FieldError message={fieldErrors.name?.[0]} />
            </div>
          </CardContent>
        </Card>

        <Card className="card-soft">
          <CardHeader>
            <CardTitle className="font-display text-xl">
              Telegram connection
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="sr-only">Telegram connection option</legend>
              <label className="block cursor-pointer">
                <input
                  className="peer sr-only"
                  type="radio"
                  name="telegramTopicSyncMode"
                  value="managed"
                  required
                  checked={telegramTopicSyncMode === 'managed'}
                  onChange={() => setTelegramTopicSyncMode('managed')}
                />
                <div className="rounded-lg border border-border p-4 peer-checked:border-primary peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                  <p className="font-medium">New Telegram group</p>
                </div>
              </label>
              <label className="block cursor-pointer">
                <input
                  className="peer sr-only"
                  type="radio"
                  name="telegramTopicSyncMode"
                  value="manual"
                  required
                  checked={telegramTopicSyncMode === 'manual'}
                  onChange={() => setTelegramTopicSyncMode('manual')}
                />
                <div className="rounded-lg border border-border p-4 peer-checked:border-primary peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                  <p className="font-medium">Existing Telegram group</p>
                </div>
              </label>
            </fieldset>
            <FieldError message={fieldErrors.telegramTopicSyncMode?.[0]} />
          </CardContent>
        </Card>

        <Card className="card-soft">
          <CardHeader>
            <CardTitle className="font-display text-xl">
              Schedule & pacing
            </CardTitle>
            <CardDescription>
              Capacity and rhythm apply to every pace group in this batch.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="maxMembers">Maximum members</Label>
                <Input
                  id="maxMembers"
                  name="maxMembers"
                  type="number"
                  min={1}
                  defaultValue={
                    initialData?.maxMembers ?? state?.fields?.maxMembers ?? 60
                  }
                />
                <FieldError message={fieldErrors.maxMembers?.[0]} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="paceGroupCount">Pace groups</Label>
                <Input
                  id="paceGroupCount"
                  name="paceGroupCount"
                  type="number"
                  min={1}
                  defaultValue={
                    initialData?.paceGroupCount ??
                    state?.fields?.paceGroupCount ??
                    3
                  }
                />
                <FieldError message={fieldErrors.paceGroupCount?.[0]} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="startDate">Reading start date</Label>
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  defaultValue={
                    formattedDefaultDate ??
                    (typeof state?.fields?.startDate === 'string'
                      ? state.fields.startDate
                      : undefined)
                  }
                />
                <FieldError message={fieldErrors.startDate?.[0]} />
              </div>
            </div>

            <Separator />

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Reading days</Label>
                  <span className="text-xs text-muted-foreground">
                    {selectedReadingDays.length}{' '}
                    {selectedReadingDays.length === 1 ? 'day' : 'days'} / week
                  </span>
                </div>
                <MultiWeekdayPicker
                  selectedDays={selectedReadingDays}
                  onToggleDay={toggleReadingDay}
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

              <div className="min-w-0 space-y-4">
                <div className="space-y-2">
                  <Label>Attendance day</Label>
                  <SingleWeekdayPicker
                    selectedDay={selectedAttendanceDay}
                    onSelectDay={setSelectedAttendanceDay}
                    conflictingDays={selectedReadingDays}
                    error={
                      hasAttendanceConflict
                        ? 'Attendance day cannot be one of the reading days'
                        : fieldErrors.attendanceDay?.[0]
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="attendanceTime">
                    Attendance submission deadline
                  </Label>
                  <Input
                    id="attendanceTime"
                    name="attendanceTime"
                    type="time"
                    value={selectedAttendanceTime}
                    onChange={(e) => setSelectedAttendanceTime(e.target.value)}
                    className="w-full sm:w-48"
                    required
                  />
                  <FieldError message={fieldErrors.attendanceTime?.[0]} />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card className="card-soft">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <p className="font-display text-xl">Batch admins</p>

              <Button asChild variant="ghost" size="sm" className="gap-2">
                <Link href="/admin/platform/roles">
                  <UserPlus className="size-4" />
                  Invite admin
                </Link>
              </Button>
            </CardTitle>

            <CardDescription>
              Pick at least 1. People previously assigned show up first.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedAdmins.map((admin) => (
              <input
                key={admin.profileId}
                type="hidden"
                name="adminIds"
                value={admin.profileId}
              />
            ))}

            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={pickerOpen}
                    className="w-full justify-between font-normal"
                  >
                    Search admins…
                    <ChevronsUpDown className="size-4 opacity-50" />
                  </Button>
                }
              />

              <PopoverContent
                className="w-[--radix-popover-trigger-width] p-0"
                align="start"
              >
                <Command>
                  <CommandInput placeholder="Type a name or email…" />
                  <CommandList>
                    <CommandEmpty>No admins found.</CommandEmpty>
                    {suggested.length > 0 && (
                      <CommandGroup heading="Previously assigned">
                        {suggested.map((admin) => (
                          <AdminItem
                            key={admin.profileId}
                            admin={admin}
                            isSelected={selectedIds.includes(admin.profileId)}
                            disabled={false}
                            onSelect={() => toggleAdmin(admin.profileId)}
                          />
                        ))}
                      </CommandGroup>
                    )}
                    {others.length > 0 && (
                      <CommandGroup heading="All admins">
                        {others.map((admin) => (
                          <AdminItem
                            key={admin.profileId}
                            admin={admin}
                            isSelected={selectedIds.includes(admin.profileId)}
                            disabled={false}
                            onSelect={() => toggleAdmin(admin.profileId)}
                          />
                        ))}
                      </CommandGroup>
                    )}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            <div className="space-y-2">
              {selectedAdmins.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No admins assigned yet — defaults to you if left empty.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedAdmins.map((admin) => (
                    <Badge
                      key={admin.profileId}
                      variant="secondary"
                      className="gap-2 rounded-full py-2 pl-4 pr-2"
                    >
                      {admin.displayName}
                      <button
                        type="button"
                        onClick={() => toggleAdmin(admin.profileId)}
                        className="rounded-full p-0.5 hover:bg-background/60"
                        aria-label={`Remove ${admin.displayName}`}
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <FieldError message={fieldErrors.adminIds?.[0]} />
          </CardContent>
        </Card>

        {state?.errors?.formErrors?.[0] && (
          <p className="text-xs text-destructive">
            {state.errors.formErrors[0]}
          </p>
        )}

        <div className="flex gap-4">
          <Button
            type="submit"
            className="flex-1"
            disabled={isPending}
            aria-disabled={isPending}
          >
            {isPending ? 'Saving…' : isEditing ? 'Update batch' : 'Save batch'}
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/admin/platform/batches">Cancel</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}

function AdminItem({
  admin,
  isSelected,
  disabled,
  onSelect,
}: {
  admin: AdminOption;
  isSelected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <CommandItem
      value={`${admin.displayName} ${admin.email}`}
      disabled={disabled}
      onSelect={onSelect}
      className={cn(disabled && 'opacity-50')}
    >
      <Check
        className={cn('mr-2 size-4', isSelected ? 'opacity-100' : 'opacity-0')}
      />
      <div className="flex flex-1 flex-col">
        <span>{admin.displayName}</span>
        <span className="text-xs text-muted-foreground">{admin.email}</span>
      </div>
    </CommandItem>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;

  return <p className="text-xs text-destructive">{message}</p>;
}
