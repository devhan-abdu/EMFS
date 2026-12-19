import { effectiveDateForStep } from '@/lib/curriculum/schedule';

export type CatalogSequenceGroup = {
  id: string;
  name: string;
  minPages: number;
  maxPages: number;
};

export type CatalogSequenceInput = {
  batch: {
    startDate: string | null;
    readingDaysPerWeek: number;
  };
  groups: CatalogSequenceGroup[];
  slots: {
    slot: number;
    title: string;
    pageCount: number | null;
  }[];
};

export type CatalogSequenceEntry = {
  slot: number;
  title: string;
  pageCount: number | null;
  completionDates: {
    groupId: string;
    date: string | null;
  }[];
};

export function buildCatalogSequence({
  batch,
  groups,
  slots,
}: CatalogSequenceInput): CatalogSequenceEntry[] {
  const progressByGroup = new Map(
    groups.map((group) => [
      group.id,
      {
        cumulativeSteps: 0,
        canEstimate: Boolean(batch.startDate) && group.maxPages > 0,
      },
    ]),
  );

  return [...slots]
    .sort((first, second) => first.slot - second.slot)
    .map((slot) => ({
      slot: slot.slot,
      title: slot.title,
      pageCount: slot.pageCount,
      completionDates: groups.map((group) => {
        const progress = progressByGroup.get(group.id);
        if (!progress || !progress.canEstimate || !batch.startDate) {
          return { groupId: group.id, date: null };
        }

        if (slot.pageCount === null || slot.pageCount <= 0) {
          progress.canEstimate = false;
          return { groupId: group.id, date: null };
        }

        progress.cumulativeSteps += Math.ceil(slot.pageCount / group.maxPages);

        return {
          groupId: group.id,
          date: effectiveDateForStep(
            batch.startDate,
            progress.cumulativeSteps,
            batch.readingDaysPerWeek,
          ),
        };
      }),
    }));
}
