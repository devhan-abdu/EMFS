'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { AttendanceReminderForm } from '@/components/admin/curriculum/attendance-reminder-form';

export function AttendanceQuickPost({
  paceGroupId,
  attendanceNumber,
  initialContent,
  isRetry,
  isPublished = false,
  size = 'lg',
}: {
  paceGroupId: string;
  attendanceNumber: number;
  initialContent: string;
  isRetry: boolean;
  isPublished?: boolean;
  size?: 'sm' | 'lg' | 'default';
}) {
  const [open, setOpen] = useState(false);

  if (open) {
    return (
      <div className="w-full">
        <AttendanceReminderForm
          paceGroupId={paceGroupId}
          attendanceNumber={attendanceNumber}
          initialContent={initialContent}
          isRetry={isRetry}
          isPublished={isPublished}
          onCancel={() => setOpen(false)}
        />
      </div>
    );
  }

  return (
    <Button
      type="button"
      size={size}
      disabled={isPublished}
      className="w-full sm:w-auto"
      onClick={() => setOpen(true)}
    >
      {isPublished
        ? 'Published'
        : isRetry
          ? 'Retry attendance post'
          : 'Post attendance'}
    </Button>
  );
}
