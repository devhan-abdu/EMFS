'use client';

import { SettingsAndOffsetsView } from '@/components/admin/settings/settings-and-offsets-view';
import type { PaceGroupScheduleRow } from '@/lib/services/batches/batch-settings';
import type { BatchBreakWithScope } from '@/lib/services/batches/breaks';
import { DEFAULT_ATTENDANCE_CLOSE_TIME } from '@/lib/validations/batch-settings';

export function BatchSettingsForm({
  batchId,
  batchName,
  readingDays,
  attendanceDay,
  attendanceTime,
  attendanceCloseTime = DEFAULT_ATTENDANCE_CLOSE_TIME,
  paceGroups = [],
  initialBreaks = [],
  role = 'batch_admin',
}: {
  batchId: string;
  batchName: string;
  readingDays: number[];
  attendanceDay: number;
  attendanceTime: string;
  attendanceCloseTime?: string;
  paceGroups?: PaceGroupScheduleRow[];
  initialBreaks?: BatchBreakWithScope[];
  role?: 'super_admin' | 'batch_admin' | 'pace_admin';
}) {
  return (
    <SettingsAndOffsetsView
      batch={{
        id: batchId,
        name: batchName,
        readingDays,
        attendanceDay,
        attendanceTime,
        attendanceCloseTime,
      }}
      paceGroups={paceGroups}
      initialBreaks={initialBreaks}
      role={role}
    />
  );
}
