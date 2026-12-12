import { BookOpen, CalendarDays } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type {
  CatalogSequenceEntry,
  CatalogSequenceGroup,
} from '@/lib/curriculum/catalog-sequence';

type CatalogSequenceListProps = {
  entries: CatalogSequenceEntry[];
  groups: CatalogSequenceGroup[];
};

const dateFormatter = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatCompletionDate(date: string | null) {
  if (!date) return 'Not estimable';
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}

function formatPaceRange(group: CatalogSequenceGroup) {
  return group.minPages === group.maxPages
    ? `${group.maxPages} pages/day`
    : `${group.minPages}–${group.maxPages} pages/day`;
}

export function CatalogSequenceList({
  entries,
  groups,
}: CatalogSequenceListProps) {
  if (!entries.length) {
    return (
      <Card className="card-soft">
        <CardContent className="flex flex-col items-center gap-2 p-6 text-center">
          <BookOpen className="size-5 text-muted-foreground" />
          <p className="text-sm font-medium">No books in the catalog yet.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <ol className="space-y-4 md:hidden">
        {entries.map((entry) => (
          <li
            key={entry.slot}
            className="relative border-l-2 border-border pl-6"
          >
            <span
              aria-hidden
              className="absolute -left-4 top-4 flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-xs font-semibold text-primary-foreground"
            >
              {entry.slot}
            </span>
            <Card className="card-soft rounded-2xl">
              <CardContent className="space-y-4 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <BookOpen className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge variant="outline">Slot {entry.slot}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {entry.pageCount
                          ? `${entry.pageCount} pages`
                          : 'Page count not set'}
                      </span>
                    </div>
                    <p className="break-words text-sm font-semibold text-foreground">
                      {entry.title}
                    </p>
                  </div>
                </div>

                {groups.length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {groups.map((group) => {
                      const estimate = entry.completionDates.find(
                        ({ groupId }) => groupId === group.id,
                      );
                      return (
                        <div
                          key={group.id}
                          className="min-w-0 rounded-xl bg-surface-container p-3"
                        >
                          <p className="truncate text-xs font-medium text-foreground">
                            {group.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatPaceRange(group)}
                          </p>
                          <p className="mt-2 flex items-center gap-2 text-sm text-foreground">
                            <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                            {formatCompletionDate(estimate?.date ?? null)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl bg-surface-container p-3 text-sm text-muted-foreground">
                    No active pace groups in this batch.
                  </p>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-max border-separate border-spacing-y-2">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="px-4 py-2 font-medium">Slot</th>
              <th className="min-w-64 px-4 py-2 font-medium">Book</th>
              {groups.map((group) => (
                <th key={group.id} className="min-w-44 px-4 py-2 font-medium">
                  <span className="block text-foreground">{group.name}</span>
                  <span>{formatPaceRange(group)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.slot} className="rounded-2xl bg-card">
                <td className="rounded-l-2xl border-y border-l border-border px-4 py-4">
                  <Badge variant="outline">#{entry.slot}</Badge>
                </td>
                <td
                  className={
                    groups.length
                      ? 'border-y border-border px-4 py-4'
                      : 'rounded-r-2xl border-y border-r border-border px-4 py-4'
                  }
                >
                  <p className="font-medium text-foreground">{entry.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {entry.pageCount
                      ? `${entry.pageCount} pages`
                      : 'Page count not set'}
                  </p>
                </td>
                {groups.map((group) => {
                  const estimate = entry.completionDates.find(
                    ({ groupId }) => groupId === group.id,
                  );
                  return (
                    <td
                      key={group.id}
                      className={
                        group.id === groups[groups.length - 1]?.id
                          ? 'rounded-r-2xl border-y border-r border-border px-4 py-4 text-sm text-foreground'
                          : 'border-y border-border px-4 py-4 text-sm text-foreground'
                      }
                    >
                      {formatCompletionDate(estimate?.date ?? null)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
