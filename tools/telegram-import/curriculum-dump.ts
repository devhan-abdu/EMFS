import { z } from 'zod';

const catalogEntrySchema = z.object({
  order: z.number().int().positive(),
  title: z.string().trim().min(1),
  aliases: z.array(z.string().trim().min(1)).default([]),
  author: z.string().trim().min(1).nullable().optional(),
  pageCount: z.number().int().positive().nullable().optional(),
  pageCountSource: z.string().nullable().optional(),
});

const curriculumEntrySchema = z.object({
  paceGroup: z.string().trim().min(1),
  bookTitle: z.string().trim().min(1).nullable(),
  paceSize: z.number().int().positive(),
  stepNumber: z.number().int().positive().nullable(),
  startPage: z.number().int().positive().nullable(),
  endPage: z.number().int().positive().nullable(),
  contentHtml: z.string(),
  imagePath: z.string().nullable().optional(),
  imagePaths: z.array(z.string()).default([]),
  messageIds: z.array(z.number().int().positive()).default([]),
});

const importDumpSchema = z.object({
  catalog: z.array(catalogEntrySchema),
  curriculumSteps: z.array(curriculumEntrySchema),
});

export type CurriculumCatalogBook = {
  order: number;
  title: string;
  aliases: string[];
  author: string | null;
  pageCount: number | null;
  pageCountSource: string | null;
};

export type CurriculumDumpStep = {
  bookTitle: string;
  paceSize: number;
  stepNumber: number;
  version: number;
  startPage: number;
  endPage: number;
  contentHtml: string;
  imagePaths: string[];
  messageIds: number[];
  sourcePaceGroups: string[];
  sourceBatchId: string;
};

export type CurriculumImportDump = {
  format: 'emfs-curriculum-import';
  version: 1;
  sourceBatchId: string;
  catalog: CurriculumCatalogBook[];
  curriculumSteps: CurriculumDumpStep[];
  warnings: Array<{ code: string; message: string }>;
  omittedSteps: Array<{
    source: string;
    paceGroup: string;
    messageIds: number[];
    reason: string;
  }>;
};

const normalize = (value: string) =>
  value.normalize('NFKC').trim().toLocaleLowerCase();

export function createCurriculumImportDump(
  sources: Array<{ name: string; data: unknown }>,
  sourceBatchId: string,
): CurriculumImportDump {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sourceBatchId,
    )
  ) {
    throw new Error('--source-batch-id must be a UUID.');
  }

  const booksByTitle = new Map<
    string,
    CurriculumCatalogBook & { pageCountConflict: boolean }
  >();
  const titlesByOrder = new Map<number, string>();
  const warnings: CurriculumImportDump['warnings'] = [];
  const omittedSteps: CurriculumImportDump['omittedSteps'] = [];
  const stepVariants = new Map<
    string,
    Map<
      string,
      {
        bookTitle: string;
        paceSize: number;
        stepNumber: number;
        startPage: number;
        endPage: number;
        contentHtml: string;
        imagePaths: Set<string>;
        messageIds: Set<number>;
        sourcePaceGroups: Set<string>;
      }
    >
  >();

  for (const source of sources) {
    const parsed = importDumpSchema.safeParse(source.data);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join('; ');
      throw new Error(`Invalid task dump "${source.name}": ${details}`);
    }

    for (const incoming of parsed.data.catalog) {
      const key = normalize(incoming.title);
      const occupyingTitle = titlesByOrder.get(incoming.order);
      if (occupyingTitle && normalize(occupyingTitle) !== key) {
        throw new Error(
          `Catalog order ${incoming.order} conflicts between "${occupyingTitle}" and "${incoming.title}".`,
        );
      }
      titlesByOrder.set(incoming.order, incoming.title);

      const sameTitleAtOtherOrder = [...booksByTitle.values()].find(
        (book) =>
          normalize(book.title) === key && book.order !== incoming.order,
      );
      if (sameTitleAtOtherOrder) {
        throw new Error(
          `"${incoming.title}" has conflicting catalog orders ${sameTitleAtOtherOrder.order} and ${incoming.order}.`,
        );
      }

      const existing = booksByTitle.get(key);
      if (!existing) {
        booksByTitle.set(key, {
          order: incoming.order,
          title: incoming.title,
          aliases: [...new Set(incoming.aliases)],
          author: incoming.author ?? null,
          pageCount: incoming.pageCount ?? null,
          pageCountSource: incoming.pageCountSource ?? null,
          pageCountConflict: false,
        });
        continue;
      }

      existing.aliases = [
        ...new Set([...existing.aliases, ...incoming.aliases]),
      ];
      if (
        existing.author &&
        incoming.author &&
        normalize(existing.author) !== normalize(incoming.author)
      ) {
        warnings.push({
          code: 'BOOK_AUTHOR_CONFLICT',
          message: `"${existing.title}" has conflicting author values in the source dumps; keeping "${existing.author}".`,
        });
      } else {
        existing.author ??= incoming.author ?? null;
      }

      if (
        existing.pageCount !== null &&
        incoming.pageCount != null &&
        existing.pageCount !== incoming.pageCount
      ) {
        existing.pageCountConflict = true;
        existing.pageCount = null;
        existing.pageCountSource = null;
        warnings.push({
          code: 'BOOK_PAGE_COUNT_CONFLICT',
          message: `"${existing.title}" has conflicting page counts in the source dumps; leaving the database page count unchanged.`,
        });
      } else if (!existing.pageCountConflict) {
        existing.pageCount ??= incoming.pageCount ?? null;
        existing.pageCountSource ??= incoming.pageCountSource ?? null;
      }
    }

    for (const entry of parsed.data.curriculumSteps) {
      if (
        entry.bookTitle === null ||
        entry.stepNumber === null ||
        entry.startPage === null ||
        entry.endPage === null
      ) {
        omittedSteps.push({
          source: source.name,
          paceGroup: entry.paceGroup,
          messageIds: entry.messageIds,
          reason: 'Missing book title, curriculum step number, or page range.',
        });
        continue;
      }
      if (entry.endPage < entry.startPage) {
        omittedSteps.push({
          source: source.name,
          paceGroup: entry.paceGroup,
          messageIds: entry.messageIds,
          reason: `Invalid page range ${entry.startPage}-${entry.endPage}.`,
        });
        continue;
      }
      if (!booksByTitle.has(normalize(entry.bookTitle))) {
        omittedSteps.push({
          source: source.name,
          paceGroup: entry.paceGroup,
          messageIds: entry.messageIds,
          reason: `Book "${entry.bookTitle}" is not present in the catalog.`,
        });
        continue;
      }

      const key = `${normalize(entry.bookTitle)}|${entry.paceSize}|${entry.stepNumber}`;
      const rangeKey = `${entry.startPage}-${entry.endPage}`;
      let variants = stepVariants.get(key);
      if (!variants) {
        variants = new Map();
        stepVariants.set(key, variants);
      }
      let variant = variants.get(rangeKey);
      if (!variant) {
        variant = {
          bookTitle: booksByTitle.get(normalize(entry.bookTitle))!.title,
          paceSize: entry.paceSize,
          stepNumber: entry.stepNumber,
          startPage: entry.startPage,
          endPage: entry.endPage,
          contentHtml: entry.contentHtml,
          imagePaths: new Set(),
          messageIds: new Set(),
          sourcePaceGroups: new Set(),
        };
        variants.set(rangeKey, variant);
      } else if (variant.contentHtml.trim() !== entry.contentHtml.trim()) {
        warnings.push({
          code: 'DUPLICATE_STEP_CONTENT_CONFLICT',
          message: `"${variant.bookTitle}" pace ${variant.paceSize}, step ${variant.stepNumber}, pages ${rangeKey} has different captions; keeping the first source caption.`,
        });
      }
      for (const imagePath of [
        ...entry.imagePaths,
        ...(entry.imagePath ? [entry.imagePath] : []),
      ]) {
        variant.imagePaths.add(imagePath);
      }
      entry.messageIds.forEach((id) => variant.messageIds.add(id));
      variant.sourcePaceGroups.add(entry.paceGroup);
    }
  }

  const catalog = [...booksByTitle.values()]
    .map((book) => ({
      order: book.order,
      title: book.title,
      aliases: book.aliases,
      author: book.author,
      pageCount: book.pageCount,
      pageCountSource: book.pageCountSource,
    }))
    .sort((a, b) => a.order - b.order);
  const catalogOrderByTitle = new Map(
    catalog.map((book) => [normalize(book.title), book.order]),
  );
  const curriculumSteps: CurriculumDumpStep[] = [];

  for (const variants of stepVariants.values()) {
    const sortedVariants = [...variants.values()].sort(
      (a, b) => a.startPage - b.startPage || a.endPage - b.endPage,
    );
    sortedVariants.forEach((variant, index) => {
      curriculumSteps.push({
        bookTitle: variant.bookTitle,
        paceSize: variant.paceSize,
        stepNumber: variant.stepNumber,
        version: index + 1,
        startPage: variant.startPage,
        endPage: variant.endPage,
        contentHtml: variant.contentHtml,
        imagePaths: [...variant.imagePaths].sort(),
        messageIds: [...variant.messageIds].sort((a, b) => a - b),
        sourcePaceGroups: [...variant.sourcePaceGroups].sort(),
        sourceBatchId,
      });
    });
  }
  curriculumSteps.sort(
    (a, b) =>
      (catalogOrderByTitle.get(normalize(a.bookTitle)) ??
        Number.MAX_SAFE_INTEGER) -
        (catalogOrderByTitle.get(normalize(b.bookTitle)) ??
          Number.MAX_SAFE_INTEGER) ||
      a.paceSize - b.paceSize ||
      a.stepNumber - b.stepNumber ||
      a.version - b.version,
  );

  return {
    format: 'emfs-curriculum-import',
    version: 1,
    sourceBatchId,
    catalog,
    curriculumSteps,
    warnings,
    omittedSteps,
  };
}
