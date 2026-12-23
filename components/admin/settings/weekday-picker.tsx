'use client';

import { cn } from '@/lib/utils';
import { WEEKDAY_OPTIONS } from '@/lib/validations/batch-settings';

type MultiWeekdayPickerProps = {
  selectedDays: number[];
  onToggleDay: (day: number) => void;
  name?: string;
  disabledDays?: number[];
  error?: string;
};

export function MultiWeekdayPicker({
  selectedDays,
  onToggleDay,
  name = 'readingDays',
  disabledDays = [],
  error,
}: MultiWeekdayPickerProps) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {WEEKDAY_OPTIONS.map((day) => {
          const isSelected = selectedDays.includes(day.value);
          const isDisabled = disabledDays.includes(day.value);

          return (
            <label
              key={day.value}
              className={cn(
                'inline-flex min-h-10 min-w-12 cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-xs font-medium transition-colors select-none',
                isSelected
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface-container text-foreground hover:bg-muted',
                isDisabled && 'cursor-not-allowed opacity-40',
              )}
            >
              <input
                type="checkbox"
                name={name}
                value={day.value}
                checked={isSelected}
                disabled={isDisabled}
                onChange={() => onToggleDay(day.value)}
                className="sr-only"
              />
              <span>{day.shortLabel}</span>
            </label>
          );
        })}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}

type SingleWeekdayPickerProps = {
  selectedDay: number;
  onSelectDay: (day: number) => void;
  name?: string;
  conflictingDays?: number[];
  error?: string;
};

export function SingleWeekdayPicker({
  selectedDay,
  onSelectDay,
  name = 'attendanceDay',
  conflictingDays = [],
  error,
}: SingleWeekdayPickerProps) {
  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={selectedDay} />
      <div className="flex flex-wrap gap-2">
        {WEEKDAY_OPTIONS.map((day) => {
          const isSelected = selectedDay === day.value;
          const isConflict = conflictingDays.includes(day.value);

          return (
            <button
              key={day.value}
              type="button"
              onClick={() => onSelectDay(day.value)}
              disabled={isConflict}
              aria-pressed={isSelected}
              title={
                isConflict
                  ? `${day.label} is already selected as a reading day`
                  : day.label
              }
              className={cn(
                'inline-flex min-h-10 min-w-12 items-center justify-center rounded-lg border px-2 py-2 text-xs font-medium transition-colors select-none',
                isSelected
                  ? isConflict
                    ? 'border-destructive bg-destructive text-destructive-foreground'
                    : 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-surface-container text-foreground hover:bg-muted',
                isConflict && !isSelected && 'cursor-not-allowed opacity-40',
              )}
            >
              {day.shortLabel}
            </button>
          );
        })}
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
