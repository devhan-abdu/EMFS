'use client';

import { Download } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  buildBookMatrixCsv,
  buildWeekAttendanceCsv,
} from '@/lib/curriculum/attendance-csv';
import type { AttendanceMatrix } from '@/lib/services/curriculum/attendance';

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function AttendanceExportButtons({
  groupName,
  bookTitle,
  selectedWeek,
  submissions,
  matrix,
}: {
  groupName: string;
  bookTitle: string;
  selectedWeek: { attendanceNumber: number; attendanceDate: string } | null;
  submissions: Array<{
    name: string;
    submitted: boolean;
    hasLatePermission: boolean;
    submittedAt: Date | null;
  }>;
  matrix: AttendanceMatrix;
}) {
  const groupSlug = slugify(groupName) || 'pace-group';
  const bookSlug = slugify(bookTitle) || 'book';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {selectedWeek ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-2"
          onClick={() => {
            const csv = buildWeekAttendanceCsv({
              weekNumber: selectedWeek.attendanceNumber,
              attendanceDate: selectedWeek.attendanceDate,
              rows: submissions,
            });
            downloadCsv(
              `${groupSlug}-week-${selectedWeek.attendanceNumber}.csv`,
              csv,
            );
          }}
        >
          <Download aria-hidden="true" className="size-4" />
          Export Week CSV
        </Button>
      ) : null}

      {matrix.weeks.length > 0 ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-2"
          onClick={() => {
            const csv = buildBookMatrixCsv({
              bookTitle,
              weeks: matrix.weeks,
              members: matrix.members,
            });
            downloadCsv(`${groupSlug}-${bookSlug}-matrix.csv`, csv);
          }}
        >
          <Download aria-hidden="true" className="size-4" />
          Export Book Matrix CSV
        </Button>
      ) : null}
    </div>
  );
}
