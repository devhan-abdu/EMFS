import { db } from '@/db';
import { bookReflections, type BookReflection } from '@/db/schema';
import { isUniqueConstraintViolation } from '@/lib/services/database-errors';
import type { DbOrTx } from '@/lib/services/membership';
import type { CreateReflectionInput } from '@/lib/validations/reflections';

import { ReflectionError } from './errors';
import {
  listMemberEligibleBooksForContext,
  resolveMemberReflectionContext,
} from './queries';

export async function createReflectionForProfile(
  profileId: string,
  input: CreateReflectionInput,
  executor: DbOrTx = db,
): Promise<BookReflection> {
  const runMutation = async (tx: DbOrTx): Promise<BookReflection> => {
    const context = await resolveMemberReflectionContext(profileId, tx);
    const eligibleBooks = await listMemberEligibleBooksForContext(context, tx);

    const isEligibleBook = eligibleBooks.some(
      (book) => book.id === input.bookId,
    );
    if (!isEligibleBook) {
      throw new ReflectionError(
        'BOOK_NOT_ELIGIBLE',
        'Selected book is not part of your pace group curriculum.',
        'bookId',
      );
    }

    const now = new Date();

    try {
      const [created] = await tx
        .insert(bookReflections)
        .values({
          profileId,
          batchId: context.batchId,
          paceGroupId: context.paceGroupId,
          bookId: input.bookId,
          title: input.title,
          content: input.content,
          visibility: input.visibility,
          source: 'in_app',
          attendanceNumber: null,
          telegramChatId: null,
          telegramMessageId: null,
          postedAt: now,
        })
        .returning();

      if (!created) {
        throw new Error('Reflection insert did not return a record.');
      }

      return created;
    } catch (error) {
      if (
        isUniqueConstraintViolation(
          error,
          'book_reflections_telegram_source_unique_idx',
        ) ||
        isUniqueConstraintViolation(
          error,
          'book_reflections_attendance_unique_idx',
        )
      ) {
        throw new ReflectionError(
          'DUPLICATE_REFLECTION',
          'A conflicting reflection record already exists.',
        );
      }
      throw error;
    }
  };

  if (executor === db) {
    return db.transaction(runMutation);
  }

  return runMutation(executor);
}
