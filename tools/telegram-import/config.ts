import { z } from 'zod';

const topicSchema = z
  .object({
    /** Name of the EMFS pace group (created if it does not exist). */
    paceGroup: z.string().trim().min(1),
    /**
     * The pace group's page range per task, as in the database
     * (`pace_groups.min_pages` / `max_pages`). A fixed pace uses the same
     * number twice, e.g. 5 and 5. The max also becomes the steps' pace size.
     */
    minPages: z.number().int().positive(),
    maxPages: z.number().int().positive(),
    /**
     * Folder (inside the export folder) holding this topic's own export, when
     * each topic was exported separately. Every image post in it belongs to
     * this pace group.
     */
    exportDir: z.string().trim().min(1).optional(),
    /**
     * Message id of the topic's first message, when topics come from one
     * combined group export.
     */
    rootId: z.number().int().positive().optional(),
    /**
     * true (default): the posts become this pace group's daily tasks in the
     * batch. false: they only fill the task bank (steps), for example another
     * batch's old posts. Use false for exports whose dates are not this
     * batch's days.
     */
    storeDailyTasks: z.boolean().default(true),
  })
  .refine((t) => t.minPages <= t.maxPages, {
    message: 'minPages cannot exceed maxPages',
  })
  .refine((t) => t.exportDir !== undefined || t.rootId !== undefined, {
    message: 'each topic needs either exportDir or rootId',
  });

const bookSchema = z.object({
  /** Reading order in the catalog (1 = first). Must be unique. */
  order: z.number().int().positive(),
  /** Title shown to members; used to find or create the catalog book. */
  title: z.string().trim().min(1),
  /** Other spellings that appear in captions. The title itself always matches. */
  aliases: z.array(z.string().trim().min(1)).default([]),
  author: z.string().trim().min(1).optional(),
  /** Total pages. If omitted it is taken from a finished book's last task. */
  pageCount: z.number().int().positive().optional(),
});

export const importConfigSchema = z
  .object({
    /** Batch name (or id) the pace groups belong to. */
    batch: z.string().trim().min(1),
    /** Deprecated compatibility field; sender IDs do not affect extraction. */
    allowedSenderIds: z.array(z.string().trim().min(1)).default([]),
    /** A post needs this score from the task classifier (default 7). */
    minTaskScore: z.number().int().min(1).default(7),
    topics: z.array(topicSchema).min(1),
    books: z.array(bookSchema).min(1),
  })
  .superRefine((config, ctx) => {
    // Sources that feed the same pace group must agree on its range, and only
    // one of them may write daily tasks.
    const groups = new Map<
      string,
      { min: number; max: number; dailies: number }
    >();
    config.topics.forEach((t, i) => {
      const key = t.paceGroup.toLowerCase();
      const seen = groups.get(key);
      if (!seen) {
        groups.set(key, {
          min: t.minPages,
          max: t.maxPages,
          dailies: t.storeDailyTasks ? 1 : 0,
        });
        return;
      }
      if (seen.min !== t.minPages || seen.max !== t.maxPages) {
        ctx.addIssue({
          code: 'custom',
          path: ['topics', i],
          message: `"${t.paceGroup}" is listed with different page ranges (${seen.min}-${seen.max} and ${t.minPages}-${t.maxPages})`,
        });
      }
      if (t.storeDailyTasks) seen.dailies += 1;
      if (seen.dailies > 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['topics', i, 'storeDailyTasks'],
          message: `only one source of "${t.paceGroup}" can store daily tasks; set storeDailyTasks to false on the others`,
        });
      }
    });

    const seenOrders = new Set<number>();
    const seenTitles = new Set<string>();
    config.books.forEach((book, i) => {
      if (seenOrders.has(book.order)) {
        ctx.addIssue({
          code: 'custom',
          path: ['books', i, 'order'],
          message: `order ${book.order} is used twice`,
        });
      }
      seenOrders.add(book.order);
      const key = book.title.toLowerCase();
      if (seenTitles.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['books', i, 'title'],
          message: `"${book.title}" is listed twice`,
        });
      }
      seenTitles.add(key);
    });
  });

export type ImportConfig = z.output<typeof importConfigSchema>;
export type ImportTopicConfig = ImportConfig['topics'][number];
export type ImportBookConfig = ImportConfig['books'][number];

/**
 * Stable id for a topic inside one run: its Telegram root id when it has one,
 * otherwise a negative number from its position (per-topic exports).
 */
export function topicKey(topic: ImportTopicConfig, index: number): number {
  return topic.rootId ?? -(index + 1);
}

export function parseImportConfig(raw: unknown): ImportConfig {
  const parsed = importConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid import config:\n${detail}`);
  }
  return parsed.data;
}
