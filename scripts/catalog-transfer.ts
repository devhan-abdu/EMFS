/**
 * Moves the catalog (books in order + the task bank) between databases, for
 * example from your local database to the remote one.
 *
 *   pnpm catalog:export [file]            writes the catalog from DATABASE_URL
 *   pnpm catalog:import <file> [--dry-run] loads it into DATABASE_URL
 *
 * Only catalog_slots, books and curriculum_steps are moved. Ids are kept, and
 * images stay as the Cloudinary URLs they already are. Links to local batches
 * and users (created_by, source_batch_id) are cleared because those rows do
 * not exist in the other database. Importing is safe to repeat: rows that are
 * already there (same id) are skipped; a clash on the reading order or the
 * step key stops everything and changes nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

import { asc } from 'drizzle-orm';

import { db } from '@/db';
import { books, catalogSlots, curriculumSteps } from '@/db/schema';

type Dump = {
  format: 'emfs-catalog';
  version: 1;
  exportedAt: string;
  catalogSlots: Record<string, unknown>[];
  books: Record<string, unknown>[];
  curriculumSteps: Record<string, unknown>[];
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean', default: false } },
});
const [command, file] = positionals;

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const toDate = (v: unknown) => new Date(String(v));

async function exportCatalog(target: string) {
  const slots = await db
    .select()
    .from(catalogSlots)
    .orderBy(asc(catalogSlots.sequenceOrder));
  const bookRows = await db.select().from(books);
  const steps = await db
    .select()
    .from(curriculumSteps)
    .orderBy(
      asc(curriculumSteps.catalogSlotId),
      asc(curriculumSteps.paceSize),
      asc(curriculumSteps.stepNumber),
      asc(curriculumSteps.version),
    );

  const dump: Dump = {
    format: 'emfs-catalog',
    version: 1,
    exportedAt: new Date().toISOString(),
    catalogSlots: slots,
    books: bookRows,
    curriculumSteps: steps.map((s) => ({
      ...s,
      createdBy: null,
      sourceBatchId: null,
    })),
  };
  writeFileSync(target, JSON.stringify(dump, null, 2));
  console.log(
    `\nExported ${slots.length} catalog slot(s), ${bookRows.length} book(s), ${steps.length} task step(s) to ${target}\n`,
  );
}

class DryRunDone extends Error {}

async function importCatalog(source: string, dryRun: boolean) {
  const dump = JSON.parse(readFileSync(source, 'utf8')) as Dump;
  if (dump.format !== 'emfs-catalog' || dump.version !== 1) {
    fail('This is not an EMFS catalog export (format or version differs).');
  }

  const counts = { slots: 0, books: 0, steps: 0 };
  try {
    await db.transaction(async (tx) => {
      for (const r of dump.catalogSlots) {
        const rows = await tx
          .insert(catalogSlots)
          .values({
            ...(r as typeof catalogSlots.$inferInsert),
            archivedAt: r.archivedAt ? toDate(r.archivedAt) : null,
            createdAt: toDate(r.createdAt),
            updatedAt: toDate(r.updatedAt),
          })
          .onConflictDoNothing({ target: catalogSlots.id })
          .returning({ id: catalogSlots.id });
        counts.slots += rows.length;
      }
      for (const r of dump.books) {
        const rows = await tx
          .insert(books)
          .values({
            ...(r as typeof books.$inferInsert),
            createdAt: toDate(r.createdAt),
            updatedAt: toDate(r.updatedAt),
          })
          .onConflictDoNothing({ target: books.id })
          .returning({ id: books.id });
        counts.books += rows.length;
      }
      for (const r of dump.curriculumSteps) {
        const rows = await tx
          .insert(curriculumSteps)
          .values({
            ...(r as typeof curriculumSteps.$inferInsert),
            createdBy: null,
            sourceBatchId: null,
            createdAt: toDate(r.createdAt),
            updatedAt: toDate(r.updatedAt),
          })
          .onConflictDoNothing({ target: curriculumSteps.id })
          .returning({ id: curriculumSteps.id });
        counts.steps += rows.length;
      }
      if (dryRun) throw new DryRunDone();
    });
  } catch (error) {
    if (!(error instanceof DryRunDone)) throw error;
  }

  console.log(
    `\n${dryRun ? 'Dry run, nothing written. Would add' : 'Added'} ${counts.slots} slot(s), ${counts.books} book(s), ${counts.steps} task step(s).` +
      `\nAlready present and skipped: ${dump.catalogSlots.length - counts.slots} slot(s), ${dump.books.length - counts.books} book(s), ${dump.curriculumSteps.length - counts.steps} step(s).\n`,
  );
}

async function main() {
  if (command === 'export') {
    await exportCatalog(file ?? 'catalog-export.json');
  } else if (command === 'import' && file) {
    await importCatalog(file, values['dry-run']);
  } else {
    fail(
      'Usage:\n  pnpm catalog:export [file]\n  pnpm catalog:import <file> [--dry-run]',
    );
  }
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
