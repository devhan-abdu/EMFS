import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { batches } from '@/db/schema';

/**
 * Updates a batch's weekly reading cadence setting.
 */
export async function updateBatchCadence(
  batchId: string,
  readingDaysPerWeek: number,
) {
  const [updated] = await db
    .update(batches)
    .set({
      readingDaysPerWeek,
      updatedAt: new Date(),
    })
    .where(eq(batches.id, batchId))
    .returning({
      id: batches.id,
      readingDaysPerWeek: batches.readingDaysPerWeek,
    });

  return updated ?? { id: batchId, readingDaysPerWeek };
}
