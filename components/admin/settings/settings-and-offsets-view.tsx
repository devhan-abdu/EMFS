'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  ScopeSelector,
  type ScopeOption,
} from '@/components/admin/settings/scope-selector';
import { ScheduleSettingsCard } from '@/components/admin/settings/schedule-settings-card';
import { BreaksCard } from '@/components/admin/settings/breaks-card';
import type { BatchBreakWithScope } from '@/lib/services/batches/breaks';
import type { PaceGroupScheduleRow } from '@/lib/services/batches/batch-settings';

interface SettingsAndOffsetsViewProps {
  batch: {
    id: string;
    name: string;
    readingDays: number[];
    attendanceDay: number;
    attendanceTime: string;
    attendanceCloseTime: string;
  };
  paceGroups?: PaceGroupScheduleRow[];
  initialBreaks: BatchBreakWithScope[];
  role: 'super_admin' | 'batch_admin' | 'pace_admin';
  initialScopeId?: string;
  currentGroup?: {
    id: string;
    name: string;
    readingDays: number[];
    attendanceDay: number;
    attendanceTime: string;
    attendanceCloseTime: string;
  };
}

export function SettingsAndOffsetsView({
  batch,
  paceGroups = [],
  initialBreaks,
  role,
  initialScopeId,
  currentGroup,
}: SettingsAndOffsetsViewProps) {
  const router = useRouter();
  const isPaceAdmin = role === 'pace_admin';

  const defaultScope = isPaceAdmin
    ? (currentGroup?.id ?? initialScopeId ?? '')
    : (initialScopeId ?? 'all');

  const [activeScopeId, setActiveScopeId] = useState<string>(defaultScope);
  const [isFormDirty, setIsFormDirty] = useState(false);

  const scopeOptions: ScopeOption[] = useMemo(() => {
    if (isPaceAdmin) return [];
    return [
      { id: 'all', label: 'All pace groups' },
      ...paceGroups.map((g) => ({
        id: g.id,
        label: g.name,
      })),
    ];
  }, [paceGroups, isPaceAdmin]);

  const isGroupScope = isPaceAdmin || activeScopeId !== 'all';
  const activeGroup = isPaceAdmin
    ? currentGroup
    : paceGroups.find((g) => g.id === activeScopeId);

  const scopeLabel = isGroupScope
    ? (activeGroup?.name ?? 'Pace group')
    : 'All pace groups';

  const activeSchedule =
    isGroupScope && activeGroup
      ? {
          readingDays: activeGroup.readingDays,
          attendanceDay: activeGroup.attendanceDay,
          attendanceTime: activeGroup.attendanceTime,
          attendanceCloseTime: activeGroup.attendanceCloseTime,
        }
      : {
          readingDays: batch.readingDays,
          attendanceDay: batch.attendanceDay,
          attendanceTime: batch.attendanceTime,
          attendanceCloseTime: batch.attendanceCloseTime,
        };

  return (
    <div className="min-w-0 space-y-6">
      {!isPaceAdmin ? (
        <ScopeSelector
          scopes={scopeOptions}
          activeScopeId={activeScopeId}
          onScopeChange={(newScopeId) => {
            setActiveScopeId(newScopeId);
            setIsFormDirty(false);
          }}
          isDirty={isFormDirty}
        />
      ) : null}

      <ScheduleSettingsCard
        key={`settings-${activeScopeId}-${activeSchedule.readingDays.join(',')}-${activeSchedule.attendanceDay}-${activeSchedule.attendanceTime}-${activeSchedule.attendanceCloseTime}`}
        batchId={batch.id}
        paceGroupId={isGroupScope ? activeScopeId : null}
        scopeLabel={scopeLabel}
        initialReadingDays={activeSchedule.readingDays}
        initialAttendanceDay={activeSchedule.attendanceDay}
        initialAttendanceTime={activeSchedule.attendanceTime}
        initialAttendanceCloseTime={activeSchedule.attendanceCloseTime}
        paceGroupCount={paceGroups.length}
        role={role}
        onDirtyChange={setIsFormDirty}
        onSettingsSaved={() => router.refresh()}
      />

      <BreaksCard
        key={`breaks-${activeScopeId}`}
        batchId={batch.id}
        activeScopeId={activeScopeId}
        scopeLabel={scopeLabel}
        paceGroups={paceGroups.map((g) => ({ id: g.id, name: g.name }))}
        breaks={initialBreaks}
        role={role}
        onBreakCreated={() => router.refresh()}
        onBreakDeleted={() => router.refresh()}
      />
    </div>
  );
}
