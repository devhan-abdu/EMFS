import { eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { books, catalogSlots } from '@/db/schema';
import { requireSuperAdmin } from '@/lib/auth/authorize';
import {
  deleteFromCloudinary,
  isCloudinaryUrl,
} from '@/lib/services/catalog/cloudinary';
import { uploadCoverImage } from '@/lib/services/catalog/upload-cover-image';
import {
  createBookSchema,
  updateBookSchema,
  zodErrorToFieldErrors,
  type ActionResult,
  type CreateBookWithCoverInput,
  type UpdateBookWithCoverInput,
} from '@/lib/validations/catalog';
import type { FieldError } from '@/lib/validations/cover-image';

type BookResultData = {
  id: string;
  title: string;
  author: string | null;
  coverUrl: string | null;
  summary: string | null;
  pageCount: number | null;
  sequenceOrder: number;
};

export type CreateBookWithCoverResult =
  | { ok: true; data: BookResultData }
  | { ok: false; errors: FieldError[] };

export async function createBookWithCover(
  input: CreateBookWithCoverInput,
): Promise<CreateBookWithCoverResult> {
  await requireSuperAdmin();

  const parsed = createBookSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: zodErrorToFieldErrors(parsed.error) };
  }

  const data = parsed.data;
  const cover = input.cover;
  let coverUrl: string | undefined;
  let uploadedCoverUrl: string | undefined;

  if (cover) {
    const uploaded = await uploadCoverImage(cover);
    if (!uploaded.ok) {
      return { ok: false, errors: uploaded.errors };
    }
    coverUrl = uploaded.data.url;
    uploadedCoverUrl = uploaded.data.url;
  } else if (data.coverUrl) {
    coverUrl = data.coverUrl;
  }

  try {
    const book = await db.transaction(async (tx) => {
      const [slotStats] = await tx
        .select({ maxOrder: sql<number>`max(${catalogSlots.sequenceOrder})` })
        .from(catalogSlots);
      const sequenceOrder = Number(slotStats?.maxOrder ?? 0) + 1;
      const [slot] = await tx
        .insert(catalogSlots)
        .values({ sequenceOrder })
        .returning({ id: catalogSlots.id });
      const [createdBook] = await tx
        .insert(books)
        .values({
          title: data.title,
          author: data.author,
          coverUrl,
          summary: data.summary,
          pageCount: data.pageCount,
          catalogSlotId: slot.id,
        })
        .returning({
          id: books.id,
          title: books.title,
          author: books.author,
          coverUrl: books.coverUrl,
          summary: books.summary,
          pageCount: books.pageCount,
        });

      return { ...createdBook, sequenceOrder };
    });

    return { ok: true, data: book };
  } catch (error) {
    if (uploadedCoverUrl) {
      await cleanupOrphanedUpload(uploadedCoverUrl);
    }
    throw error;
  }
}

export type UpdateBookResult = ActionResult<BookResultData>;

export async function updateBookWithCover(
  input: UpdateBookWithCoverInput,
): Promise<UpdateBookResult> {
  await requireSuperAdmin();

  const parsed = updateBookSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: zodErrorToFieldErrors(parsed.error) };
  }

  const data = parsed.data;
  const cover = input.cover;
  let coverUrl: string | undefined;
  let uploadedCoverUrl: string | undefined;

  if (cover) {
    const uploaded = await uploadCoverImage(cover);
    if (!uploaded.ok) {
      return { ok: false, errors: uploaded.errors };
    }
    coverUrl = uploaded.data.url;
    uploadedCoverUrl = uploaded.data.url;
  } else if (data.coverUrl) {
    coverUrl = data.coverUrl;
  }

  try {
    const [existing] = await db
      .select({
        id: books.id,
        sequenceOrder: catalogSlots.sequenceOrder,
      })
      .from(books)
      .innerJoin(catalogSlots, eq(catalogSlots.id, books.catalogSlotId))
      .where(eq(books.id, data.bookId))
      .limit(1);

    if (!existing) {
      if (uploadedCoverUrl) {
        await cleanupOrphanedUpload(uploadedCoverUrl);
      }
      return {
        ok: false,
        errors: [
          {
            field: 'bookId',
            message: 'Book was not found.',
            code: 'BOOK_NOT_FOUND',
          },
        ],
      };
    }

    const [updated] = await db
      .update(books)
      .set({
        title: data.title,
        author: data.author ?? null,
        summary: data.summary ?? null,
        pageCount: data.pageCount,
        ...(coverUrl !== undefined ? { coverUrl } : {}),
        updatedAt: sql`now()`,
      })
      .where(eq(books.id, data.bookId))
      .returning({
        id: books.id,
        title: books.title,
        author: books.author,
        coverUrl: books.coverUrl,
        summary: books.summary,
        pageCount: books.pageCount,
      });

    return {
      ok: true,
      data: { ...updated, sequenceOrder: existing.sequenceOrder },
    };
  } catch (error) {
    if (uploadedCoverUrl) {
      await cleanupOrphanedUpload(uploadedCoverUrl);
    }
    throw error;
  }
}

export async function cleanupOrphanedUpload(
  coverReference: string,
): Promise<void> {
  if (!isCloudinaryUrl(coverReference)) {
    return;
  }

  const [existingBook] = await db
    .select({ id: books.id })
    .from(books)
    .where(eq(books.coverUrl, coverReference))
    .limit(1);

  if (existingBook) {
    return;
  }

  try {
    await deleteFromCloudinary(coverReference);
  } catch (cleanupError) {
    console.error(
      'Failed to remove orphaned cover after book creation failure',
      {
        coverReference,
        cleanupError:
          cleanupError instanceof Error
            ? {
                name: cleanupError.name,
                message: cleanupError.message,
                stack: cleanupError.stack,
              }
            : cleanupError,
      },
    );
  }
}
