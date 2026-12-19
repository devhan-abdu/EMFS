import 'server-only';

import { asc, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  batches,
  books,
  catalogSlots,
  curriculumSteps,
  paceGroups,
} from '@/db/schema';
import { sanitizeTelegramHtml } from '@/lib/curriculum/sanitize-telegram-html';

export type CatalogPaceOption = {
  paceSize: number;
  label: string;
};

export type CatalogCurriculumStep = {
  id: string;
  paceSize: number;
  stepNumber: number;
  version: number;
  startPage: number;
  endPage: number;
  content: string;
  previewHtml: string;
  imageUrl: string | null;
  sourceBatchName: string | null;
};

export type CatalogSlotDetail = {
  id: string;
  slot: number;
  archived: boolean;
  book: {
    id: string;
    title: string;
    author: string | null;
    coverUrl: string | null;
    pageCount: number | null;
  };
  paceOptions: CatalogPaceOption[];
  steps: CatalogCurriculumStep[];
};

export async function getCatalogSlot(
  slotId: string,
): Promise<CatalogSlotDetail | null> {
  const [slot] = await db
    .select({
      id: catalogSlots.id,
      slot: catalogSlots.sequenceOrder,
      archived: catalogSlots.archived,
      bookId: books.id,
      title: books.title,
      author: books.author,
      coverUrl: books.coverUrl,
      pageCount: books.pageCount,
    })
    .from(catalogSlots)
    .innerJoin(books, eq(books.catalogSlotId, catalogSlots.id))
    .where(eq(catalogSlots.id, slotId))
    .limit(1);

  if (!slot) return null;

  const paceGroupRanges = await db
    .select({
      minPages: paceGroups.minPages,
      maxPages: paceGroups.maxPages,
    })
    .from(paceGroups)
    .where(eq(paceGroups.activeCatalogSlotId, slot.id))
    .orderBy(asc(paceGroups.minPages), asc(paceGroups.maxPages));

  const steps = await db
    .select({
      id: curriculumSteps.id,
      paceSize: curriculumSteps.paceSize,
      stepNumber: curriculumSteps.stepNumber,
      version: curriculumSteps.version,
      startPage: curriculumSteps.startPage,
      endPage: curriculumSteps.endPage,
      content: curriculumSteps.content,
      imageUrl: curriculumSteps.imageUrl,
      sourceBatchName: batches.name,
    })
    .from(curriculumSteps)
    .leftJoin(batches, eq(batches.id, curriculumSteps.sourceBatchId))
    .where(eq(curriculumSteps.catalogSlotId, slot.id))
    .orderBy(
      asc(curriculumSteps.paceSize),
      asc(curriculumSteps.stepNumber),
      desc(curriculumSteps.version),
    );

  const labelsByPaceSize = new Map<number, Set<string>>();
  for (const range of paceGroupRanges) {
    const labels = labelsByPaceSize.get(range.maxPages) ?? new Set<string>();
    labels.add(
      range.minPages === range.maxPages
        ? `${range.maxPages} page`
        : `${range.minPages}–${range.maxPages} pages`,
    );
    labelsByPaceSize.set(range.maxPages, labels);
  }

  for (const step of steps) {
    if (!labelsByPaceSize.has(step.paceSize)) {
      labelsByPaceSize.set(step.paceSize, new Set([`${step.paceSize} page`]));
    }
  }

  return {
    id: slot.id,
    slot: slot.slot,
    archived: slot.archived,
    book: {
      id: slot.bookId,
      title: slot.title,
      author: slot.author,
      coverUrl: slot.coverUrl,
      pageCount: slot.pageCount,
    },
    paceOptions: [...labelsByPaceSize.entries()]
      .sort(([first], [second]) => first - second)
      .map(([paceSize, labels]) => ({
        paceSize,
        label: [...labels].join(' / '),
      })),
    steps: steps.map((step) => ({
      ...step,
      previewHtml: sanitizeTelegramHtml(step.content),
    })),
  };
}
