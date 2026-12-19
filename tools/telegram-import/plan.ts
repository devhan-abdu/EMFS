import { productDateKey } from '@/lib/curriculum/schedule';

import { topicKey, type ImportConfig } from './config';
import type { ExportTask } from './parse-export';
import {
  matchBookInCaption,
  parseBilingualPageRanges,
  parseTaskDayNumber,
} from './parse-caption';

export type PlanIssue = {
  level: 'error' | 'warning';
  code: string;
  message: string;
};

export type PlannedTask = {
  /** Topic key from `topicKey()`: the Telegram root id, or negative for per-topic exports. */
  topicRootId: number;
  paceGroup: string;
  maxPages: number;
  minPages: number;
  /** false = fills the task bank only; no daily task is written. */
  storeDailyTasks: boolean;
  messageIds: number[];
  bookTitle: string | null;
  stepNumber: number | null;
  batchDayNumber: number;
  /** Day number explicitly present in the original message, not inferred. */
  sourceDayNumber: number | null;
  parsedBy: 'pattern' | 'ai';
  aiReason: string | null;
  scheduledDate: string;
  /** Unix seconds of the Telegram post; becomes published_at. */
  postedAtUnix: number;
  /** Original Telegram export timestamp, when provided. */
  postingDate?: string;
  startPage: number | null;
  endPage: number | null;
  amharicStartPage: number | null;
  amharicEndPage: number | null;
  rangeSource: 'caption' | 'inferred' | null;
  /** Plain text, used for matching and reports. */
  caption: string;
  /** Formatted text (Telegram HTML), stored as the task content. */
  contentHtml: string;
  /** All original Telegram export paths; apply stores at most the first. */
  imagePaths: string[];
  missingImages: number;
  imagePath: string | null;
  /** Extra album photos that will not be stored (steps hold one image). */
  extraImages: number;
  classification: 'reading_task' | 'possible_reading_task';
  status: 'ok' | 'skip';
  issues: PlanIssue[];
};

export type PageCountHint = {
  pageCount: number;
  /** Where the number came from, for the report. */
  note: string;
  /** Other values seen in other pace groups, if they disagree. */
  conflicts: number[];
};

export type ImportPlan = {
  tasks: PlannedTask[];
  /**
   * Page counts worked out from finished books: a book followed by another
   * book in the same pace group ends at its last task's end page. A book still
   * being read has no hint.
   */
  pageCountHints: Map<string, PageCountHint>;
  /** Tasks found in topics that are not listed in the config. */
  unmappedTopics: Map<number, number>;
};

export type PlanOptions = {
  /** Fill a missing page range from the previous task. Off by default. */
  allowInferredRanges?: boolean;
  /** Tells the planner whether an exported image file exists on disk. */
  imageExists?: (relativePath: string) => boolean;
};

const byTime = (a: ExportTask, b: ExportTask) =>
  a.unixTime - b.unixTime || a.messageIds[0] - b.messageIds[0];

/**
 * Turns export tasks into rows ready to store. Per pace group the tasks are
 * ordered by post time; step numbers count per book, and day numbers count
 * per pace group. Anything doubtful becomes an issue, never a guess.
 */
export function buildImportPlan(
  tasks: ExportTask[],
  config: ImportConfig,
  options: PlanOptions = {},
): ImportPlan {
  const planned: PlannedTask[] = [];
  const knownRoots = new Set(config.topics.map((t, i) => topicKey(t, i)));

  const unmappedTopics = new Map<number, number>();
  for (const t of tasks) {
    if (!knownRoots.has(t.topicRootId)) {
      unmappedTopics.set(
        t.topicRootId,
        (unmappedTopics.get(t.topicRootId) ?? 0) + 1,
      );
    }
  }

  config.topics.forEach((topic, topicIndex) => {
    const key = topicKey(topic, topicIndex);
    const topicTasks = tasks.filter((t) => t.topicRootId === key).sort(byTime);

    const stepCounter = new Map<string, number>();
    const lastEnd = new Map<string, number>();
    const usedDates = new Set<string>();
    const minPages = topic.minPages;

    topicTasks.forEach((task, index) => {
      const issues: PlanIssue[] = [];
      const error = (code: string, message: string) =>
        issues.push({ level: 'error', code, message });
      const warn = (code: string, message: string) =>
        issues.push({ level: 'warning', code, message });

      const scheduledDate = productDateKey(new Date(task.unixTime * 1000));
      const aiBook = task.aiParsed?.bookTitle
        ? config.books.find((book) => book.title === task.aiParsed?.bookTitle)
        : undefined;
      const match = aiBook
        ? { kind: 'matched' as const, book: aiBook }
        : matchBookInCaption(task.caption, config.books);
      let bookTitle: string | null = null;
      let stepNumber: number | null = null;
      let startPage: number | null = null;
      let endPage: number | null = null;
      let amharicStartPage: number | null = null;
      let amharicEndPage: number | null = null;
      let rangeSource: PlannedTask['rangeSource'] = null;
      if ((task.classification ?? 'reading_task') === 'possible_reading_task') {
        error(
          'POSSIBLE_READING_TASK',
          'The classifier found an uncertain assignment. Review it; it will not be imported automatically.',
        );
      }

      if (match.kind === 'matched') {
        bookTitle = match.book.title;
        stepNumber = (stepCounter.get(bookTitle) ?? 0) + 1;
        stepCounter.set(bookTitle, stepNumber);
      } else if (match.kind === 'ambiguous') {
        error(
          'BOOK_AMBIGUOUS',
          `Caption matches several books: ${match.candidates.map((b) => b.title).join(', ')}. Add a more specific alias.`,
        );
      } else {
        error(
          'BOOK_NOT_FOUND',
          'No book from the config appears in the caption. Add an alias.',
        );
      }

      const book = match.kind === 'matched' ? match.book : null;
      const previousEnd = bookTitle ? (lastEnd.get(bookTitle) ?? 0) : 0;
      const canInferRange =
        book !== null &&
        (previousEnd > 0 ||
          options.allowInferredRanges ||
          task.aiParsed !== undefined);
      const inferRange = (
        knownStart: number | null,
        knownEnd: number | null,
      ) => {
        const start = knownStart ?? previousEnd + 1;
        const proposedEnd = knownEnd ?? start + topic.maxPages - 1;
        const end = book?.pageCount
          ? Math.min(proposedEnd, book.pageCount)
          : proposedEnd;
        return { start, end };
      };

      const parsed = parseBilingualPageRanges(task.caption);
      if (parsed.extras > 0) {
        warn(
          'RANGE_AMBIGUOUS',
          `Found ${parsed.extras + 2} page ranges; the selected language ranges will be imported for review.`,
        );
      }
      if (parsed.duplicateLanguage) {
        warn(
          'RANGE_LANGUAGE_AMBIGUOUS',
          'More than one range is labeled for the same language; the widest bounds, including the highest end page, were selected.',
        );
      }
      if (parsed.reversedRanges > 0) {
        warn(
          'RANGE_REVERSED_NORMALIZED',
          `${parsed.reversedRanges} descending page range(s) were normalized to ascending bounds.`,
        );
      }
      if (parsed.amharic) {
        amharicStartPage = parsed.amharic.startPage;
        amharicEndPage = parsed.amharic.endPage;
        if (amharicStartPage < 1 || amharicEndPage < amharicStartPage) {
          warn(
            'AMHARIC_RANGE_INVALID',
            `Amharic page range ${amharicStartPage}-${amharicEndPage} is invalid and was omitted; the English task can still be imported.`,
          );
          amharicStartPage = null;
          amharicEndPage = null;
        }
      }
      if (task.aiParsed) {
        const aiStart = task.aiParsed.startPage;
        const aiEnd = task.aiParsed.endPage;
        if (
          parsed.english &&
          (aiStart === null || aiStart === parsed.english.startPage)
        ) {
          startPage = parsed.english.startPage;
          endPage = Math.max(
            parsed.english.endPage,
            ...(aiEnd !== null ? [aiEnd] : []),
          );
        } else {
          startPage = aiStart;
          endPage = aiEnd;
        }

        if (startPage === null || endPage === null) {
          if (canInferRange) {
            const inferred = inferRange(startPage, endPage);
            startPage = inferred.start;
            endPage = inferred.end;
            rangeSource = 'inferred';
            warn(
              'RANGE_INFERRED',
              `Completed the missing page bound using ${previousEnd > 0 ? 'the previous task and pace target' : 'the book start and pace target'}: ${startPage}-${endPage}.`,
            );
          } else if (startPage !== null || endPage !== null) {
            error(
              'RANGE_INCOMPLETE',
              'Only one page bound could be determined and there is no prior task to infer the missing bound.',
            );
          } else {
            error(
              'RANGE_MISSING',
              'No page range found in the caption or resolved by AI.',
            );
          }
        } else {
          rangeSource = 'caption';
        }
      } else if (parsed.english) {
        startPage = parsed.english.startPage;
        endPage = parsed.english.endPage;
        rangeSource = 'caption';
      } else if (canInferRange) {
        const inferred = inferRange(null, null);
        startPage = inferred.start;
        endPage = inferred.end;
        rangeSource = 'inferred';
        warn(
          'RANGE_INFERRED',
          `No English page range was found; inferred ${startPage}-${endPage} from the previous task and pace target.`,
        );
      } else {
        error(
          parsed.amharic ? 'RANGE_ENGLISH_MISSING' : 'RANGE_MISSING',
          parsed.amharic
            ? 'An Amharic page range was found but no English range was provided, and no prior task was available for inference.'
            : 'No page range found in the caption (expected e.g. "pages 21-30").',
        );
      }

      if (startPage !== null && endPage !== null) {
        if (startPage > endPage) {
          const originalStart = startPage;
          startPage = endPage;
          endPage = originalStart;
          rangeSource = 'caption';
          warn(
            'RANGE_REVERSED_NORMALIZED',
            `Reversed page range was normalized to ${startPage}-${endPage}.`,
          );
        } else {
          const span = endPage - startPage + 1;
          if (span > topic.maxPages + 5) {
            const sequenceConsistent =
              previousEnd === 0 ||
              startPage === previousEnd ||
              startPage === previousEnd + 1;
            if (sequenceConsistent) {
              warn(
                'RANGE_OVER_PACE_SEQUENCE',
                `Range ${startPage}-${endPage} is ${span} pages, above this pace group's ${topic.maxPages}-page target, but continues the book's page sequence.`,
              );
            } else {
              warn(
                'RANGE_TOO_LONG',
                `Range ${startPage}-${endPage} is ${span} pages; it exceeds the ${topic.maxPages}-page pace and does not continue the previous range. Review it before import.`,
              );
            }
          } else if (span > topic.maxPages) {
            warn(
              'RANGE_OVER_PACE_BY_UP_TO_5',
              `Range ${startPage}-${endPage} is ${span} pages; it exceeds the ${topic.maxPages}-page pace by ${span - topic.maxPages}, within the allowed 5-page tolerance.`,
            );
          } else if (
            span < minPages &&
            !(book?.pageCount && endPage === book.pageCount)
          ) {
            warn(
              'RANGE_TOO_SHORT',
              `Range ${startPage}-${endPage} is ${span} pages; minimum is ${minPages}.`,
            );
          }
          if (book?.pageCount && endPage > book.pageCount) {
            warn(
              'RANGE_PAST_BOOK_END',
              `Page ${endPage} is past the end of "${book.title}" (${book.pageCount} pages); review it before import.`,
            );
          }
          if (
            bookTitle &&
            previousEnd > 0 &&
            startPage !== previousEnd &&
            startPage !== previousEnd + 1
          ) {
            warn(
              'RANGE_NOT_CONTIGUOUS',
              startPage > previousEnd + 1
                ? `Starts at page ${startPage} but the previous task ended at ${previousEnd}; pages ${previousEnd + 1}-${startPage - 1} or intervening assignments may be missing from this export. Review before importing.`
                : `Starts at page ${startPage} but the previous task ended at ${previousEnd}.`,
            );
          }
          if (bookTitle) lastEnd.set(bookTitle, endPage);
        }
      }

      if (!topic.storeDailyTasks) {
        // Task bank only: several tasks per day are fine.
      } else if (usedDates.has(scheduledDate)) {
        error(
          'DUPLICATE_DATE',
          `This pace group already has a task on ${scheduledDate}. Only one task per day is allowed.`,
        );
      } else {
        usedDates.add(scheduledDate);
      }

      let imagePath: string | null = task.imagePaths[0] ?? null;
      if (!imagePath && task.missingImages > 0) {
        warn(
          'IMAGE_NOT_EXPORTED',
          'Telegram referenced an image that was not included; image-less assignments remain valid.',
        );
      } else if (
        imagePath &&
        options.imageExists &&
        !options.imageExists(imagePath)
      ) {
        error(
          'IMAGE_FILE_MISSING',
          `Image file not found on disk: ${imagePath}`,
        );
        imagePath = null;
      }
      if (task.imagePaths.length > 1) {
        warn(
          'ALBUM',
          `Album with ${task.imagePaths.length} images; only the first is stored.`,
        );
      }
      if (!task.caption) {
        error('CAPTION_EMPTY', 'The photo has no caption text.');
      }

      planned.push({
        topicRootId: key,
        paceGroup: topic.paceGroup,
        maxPages: topic.maxPages,
        minPages,
        storeDailyTasks: topic.storeDailyTasks,
        messageIds: task.messageIds,
        bookTitle,
        stepNumber,
        batchDayNumber: index + 1,
        sourceDayNumber: task.aiParsed
          ? task.aiParsed.dayNumber
          : parseTaskDayNumber(task.caption),
        parsedBy: task.aiParsed ? 'ai' : 'pattern',
        aiReason: task.aiParsed?.reason ?? null,
        scheduledDate,
        postedAtUnix: task.unixTime,
        postingDate: task.postingDate,
        startPage,
        endPage,
        amharicStartPage,
        amharicEndPage,
        rangeSource,
        caption: task.caption,
        contentHtml: task.contentHtml,
        imagePaths: task.imagePaths,
        missingImages: task.missingImages,
        imagePath,
        extraImages: Math.max(0, task.imagePaths.length - 1),
        classification: task.classification ?? 'reading_task',
        status: issues.some((i) => i.level === 'error') ? 'skip' : 'ok',
        issues,
      });
    });
  });

  return {
    tasks: planned,
    pageCountHints: inferPageCounts(planned),
    unmappedTopics,
  };
}

/**
 * A book is finished in a pace group when a later task of a different book
 * exists. Its page count is then the largest end page that group reached.
 */
function inferPageCounts(planned: PlannedTask[]): Map<string, PageCountHint> {
  const hints = new Map<string, PageCountHint>();
  const byGroup = new Map<number, PlannedTask[]>();
  for (const t of planned) {
    if (t.status !== 'ok') continue;
    const list = byGroup.get(t.topicRootId) ?? [];
    list.push(t);
    byGroup.set(t.topicRootId, list);
  }

  for (const list of byGroup.values()) {
    list.sort((a, b) => a.batchDayNumber - b.batchDayNumber);
    const lastIndexOfBook = new Map<string, number>();
    list.forEach((t, i) => lastIndexOfBook.set(t.bookTitle!, i));

    for (const [title, lastIndex] of lastIndexOfBook) {
      const followedByOtherBook = list
        .slice(lastIndex + 1)
        .some((t) => t.bookTitle !== title);
      if (!followedByOtherBook) continue;

      const value = Math.max(
        ...list.filter((t) => t.bookTitle === title).map((t) => t.endPage!),
      );
      const existing = hints.get(title);
      if (!existing) {
        hints.set(title, {
          pageCount: value,
          note: `${list[0].paceGroup} finished it and moved on; last task ended on page ${value}`,
          conflicts: [],
        });
      } else if (existing.pageCount !== value) {
        existing.conflicts.push(value);
        existing.pageCount = Math.max(existing.pageCount, value);
      }
    }
  }
  return hints;
}
