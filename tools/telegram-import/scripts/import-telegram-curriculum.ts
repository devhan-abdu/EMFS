import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import path from 'node:path';

import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/db';
import { books, curriculumSteps } from '@/db/schema';
import {
  readCloudinaryConfig,
  uploadToCloudinary,
} from '@/lib/services/catalog/cloudinary';
import { processCoverImage } from '@/lib/services/catalog/process-cover-image';
import {
  createCurriculumImportDump,
  type CurriculumImportDump,
} from '@/tools/telegram-import/curriculum-dump';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'source-batch-id': { type: 'string' },
    report: { type: 'string' },
    'export-root': { type: 'string', default: 'telegram-import/export' },
    apply: { type: 'boolean', default: false },
  },
});

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function readDump(file: string) {
  if (!existsSync(file)) fail(`Task dump not found: ${file}`);
  return JSON.parse(readFileSync(file, 'utf8')) as unknown;
}

const normalizeTitle = (title: string) =>
  title.normalize('NFKC').trim().toLocaleLowerCase();

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

async function uploadCurriculumImage(filePath: string): Promise<string> {
  const body = new Uint8Array(await readFile(filePath));
  const processed = await processCoverImage({
    body,
    declaredType: MIME_BY_EXT[path.extname(filePath).toLowerCase()],
  });
  if (!processed.ok) {
    throw new Error(processed.errors.map((error) => error.message).join('; '));
  }
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const uploaded = await uploadToCloudinary(
        { body: processed.data.body, contentType: processed.data.contentType },
        {
          ...readCloudinaryConfig(),
          folder: process.env.CLOUDINARY_TASKS_FOLDER?.trim() || 'emfs-tasks',
        },
      );
      return uploaded.secureUrl;
    } catch (error) {
      if (!(error instanceof TypeError) || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  throw new Error(`Cloudinary upload failed for ${filePath}.`);
}

function resolveImagePath(exportRoot: string, imagePath: string): string {
  if (path.isAbsolute(imagePath)) {
    throw new Error(
      `Image path must be relative to the export root: ${imagePath}`,
    );
  }
  const resolvedRoot = path.resolve(exportRoot);
  const resolvedPath = path.resolve(resolvedRoot, imagePath);
  const relativePath = path.relative(resolvedRoot, resolvedPath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error(`Image path escapes the export root: ${imagePath}`);
  }
  return resolvedPath;
}

const importSchema = z.object({
  format: z.literal('emfs-curriculum-import'),
  version: z.literal(1),
  sourceBatchId: z.string().uuid(),
  catalog: z.array(
    z.object({
      order: z.number().int().positive(),
      title: z.string().min(1),
      aliases: z.array(z.string()),
      author: z.string().nullable(),
      pageCount: z.number().int().positive().nullable(),
      pageCountSource: z.string().nullable(),
    }),
  ),
  curriculumSteps: z.array(
    z.object({
      bookTitle: z.string().min(1),
      paceSize: z.number().int().positive(),
      stepNumber: z.number().int().positive(),
      version: z.number().int().positive(),
      startPage: z.number().int().positive(),
      endPage: z.number().int().positive(),
      contentHtml: z.string(),
      imagePaths: z.array(z.string()),
      messageIds: z.array(z.number().int().positive()),
      sourcePaceGroups: z.array(z.string()),
      sourceBatchId: z.string().uuid(),
    }),
  ),
  warnings: z.array(z.object({ code: z.string(), message: z.string() })),
  omittedSteps: z.array(
    z.object({
      source: z.string(),
      paceGroup: z.string(),
      messageIds: z.array(z.number().int().positive()),
      reason: z.string(),
    }),
  ),
});

async function applyDump(dump: CurriculumImportDump, exportRoot: string) {
  const counts = {
    stepsUpdated: 0,
    stepsAlreadyHaveImage: 0,
    stepsNotFound: 0,
    booksCovered: 0,
    imagesUploaded: 0,
    imagesMissing: 0,
  };
  const warnings: string[] = [];
  const booksByTitle = new Map<
    string,
    { id: string; catalogSlotId: string; coverUrl: string | null }
  >();
  const uploadedImages = new Map<string, string>();

  for (const step of dump.curriculumSteps) {
    const titleKey = normalizeTitle(step.bookTitle);
    let book = booksByTitle.get(titleKey);
    if (!book) {
      const [existingBook] = await db
        .select({
          id: books.id,
          catalogSlotId: books.catalogSlotId,
          coverUrl: books.coverUrl,
        })
        .from(books)
        .where(
          sql`lower(btrim(${books.title})) = lower(btrim(${step.bookTitle}))`,
        )
        .limit(1);
      if (!existingBook) {
        warnings.push(
          `Book "${step.bookTitle}" is not in the database; no rows were created.`,
        );
        counts.stepsNotFound += 1;
        continue;
      }
      book = existingBook;
      booksByTitle.set(titleKey, book);
    }

    const candidates = await db
      .select({
        id: curriculumSteps.id,
        version: curriculumSteps.version,
        startPage: curriculumSteps.startPage,
        endPage: curriculumSteps.endPage,
        imageUrl: curriculumSteps.imageUrl,
      })
      .from(curriculumSteps)
      .where(
        and(
          eq(curriculumSteps.catalogSlotId, book.catalogSlotId),
          eq(curriculumSteps.paceSize, step.paceSize),
          eq(curriculumSteps.stepNumber, step.stepNumber),
          eq(curriculumSteps.startPage, step.startPage),
          eq(curriculumSteps.endPage, step.endPage),
        ),
      );
    if (candidates.length === 0) {
      counts.stepsNotFound += 1;
      warnings.push(
        `"${step.bookTitle}" pace ${step.paceSize}, step ${step.stepNumber}, pages ${step.startPage}-${step.endPage} is not in the database; no curriculum row was created.`,
      );
      continue;
    }

    let imageUrl =
      candidates.find((candidate) => candidate.imageUrl)?.imageUrl ?? null;
    if (!imageUrl) {
      for (const relativePath of step.imagePaths) {
        const imagePath = resolveImagePath(exportRoot, relativePath);
        if (!existsSync(imagePath)) continue;
        imageUrl = uploadedImages.get(imagePath) ?? null;
        if (!imageUrl) {
          imageUrl = await uploadCurriculumImage(imagePath);
          uploadedImages.set(imagePath, imageUrl);
          counts.imagesUploaded += 1;
        }
        break;
      }
    }

    if (!imageUrl) {
      counts.imagesMissing += 1;
      warnings.push(
        `"${step.bookTitle}" pace ${step.paceSize}, step ${step.stepNumber}: no stored or available task image was found under ${exportRoot}.`,
      );
      continue;
    }

    for (const candidate of candidates) {
      if (candidate.imageUrl) {
        counts.stepsAlreadyHaveImage += 1;
        continue;
      }
      await db
        .update(curriculumSteps)
        .set({ imageUrl, updatedAt: new Date() })
        .where(eq(curriculumSteps.id, candidate.id));
      counts.stepsUpdated += 1;
    }

    if (step.stepNumber === 1 && !book.coverUrl) {
      await db
        .update(books)
        .set({ coverUrl: imageUrl, updatedAt: new Date() })
        .where(eq(books.id, book.id));
      book.coverUrl = imageUrl;
      counts.booksCovered += 1;
    }
  }

  return { counts, warnings };
}

async function main() {
  const sourceBatchId = values['source-batch-id'];
  const reportPath =
    values.report ?? 'telegram-import/curriculum-import-dump.json';
  if (positionals.length === 0) {
    fail(
      'Usage:\n  pnpm telegram:import-curriculum <task-dump.json> [task-dump.json ...] --source-batch-id <uuid> [--report <file>]\n  pnpm telegram:import-curriculum <curriculum-import-dump.json> [--apply]',
    );
  }

  const firstSource = readDump(positionals[0]);
  const isCurriculumDump =
    typeof firstSource === 'object' &&
    firstSource !== null &&
    'format' in firstSource &&
    firstSource.format === 'emfs-curriculum-import';
  let dump: CurriculumImportDump;

  if (isCurriculumDump) {
    if (positionals.length !== 1) {
      fail('Pass only one standalone curriculum dump when applying it.');
    }
    dump = importSchema.parse(firstSource);
    if (sourceBatchId && sourceBatchId !== dump.sourceBatchId) {
      fail('--source-batch-id does not match the standalone dump.');
    }
  } else {
    if (values.apply) {
      fail(
        'Build and review the standalone curriculum dump first; --apply accepts only that dump.',
      );
    }
    if (!sourceBatchId) {
      fail('Building a curriculum dump requires --source-batch-id <uuid>.');
    }
    dump = createCurriculumImportDump(
      positionals.map((name) => ({
        name,
        data: name === positionals[0] ? firstSource : readDump(name),
      })),
      sourceBatchId,
    );
    writeFileSync(reportPath, `${JSON.stringify(dump, null, 2)}\n`);
    console.log(
      `Independent catalog/curriculum dump written to ${reportPath}: ${dump.catalog.length} book(s), ${dump.curriculumSteps.length} curriculum step(s).`,
    );
  }

  for (const warning of dump.warnings) {
    console.warn(`Warning [${warning.code}]: ${warning.message}`);
  }
  for (const step of dump.omittedSteps) {
    console.warn(
      `Omitted ${step.paceGroup} messages ${step.messageIds.join(',') || '(no IDs)'}: ${step.reason}`,
    );
  }

  if (!values.apply) {
    console.log(
      isCurriculumDump
        ? `Dry run only: database was not changed. Review ${positionals[0]}, then rerun with --apply to fill missing image URLs on existing database rows.`
        : 'Dump created only: database was not changed. Review it, then pass the standalone dump path with --apply to fill image URLs on existing database rows.',
    );
    return;
  }

  const { counts, warnings } = await applyDump(dump, values['export-root']);
  for (const warning of warnings) {
    console.warn(`Warning [IMAGE_NOT_FOUND]: ${warning}`);
  }
  console.log(
    `Image backfill complete: ${counts.stepsUpdated} existing curriculum step(s) updated, ${counts.stepsAlreadyHaveImage} already had images, ${counts.stepsNotFound} matching steps not found, ${counts.booksCovered} book cover(s) set, ${counts.imagesUploaded} image(s) uploaded, ${counts.imagesMissing} task(s) without an available image.`,
  );
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$client.end();
  });
