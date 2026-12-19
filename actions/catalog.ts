'use server';

import {
  AuthzError,
  authzErrorToFieldError,
  requireSuperAdmin,
} from '@/lib/auth/authorize';
import {
  createBookWithCover,
  updateBookWithCover,
} from '@/lib/services/catalog/create-book';
import {
  archiveCatalogSlot,
  deleteBook,
  type ArchiveCatalogSlotResult,
  type DeleteBookResult,
} from '@/lib/services/catalog/delete-book';
import {
  getCatalog,
  type PaginatedCatalogResult,
} from '@/lib/services/catalog/get-catalog';
import { searchGoogleBooks } from '@/lib/services/catalog/google-books';
import {
  reorderBooks,
  reorderCatalogSlots,
} from '@/lib/services/catalog/reorder-catalog';
import {
  reorderBooksSchema,
  reorderSlotsSchema,
  zodErrorToFieldErrors,
  type ActionResult,
  type CreateBookWithCoverInput,
  type GetCatalogInput,
  type UpdateBookWithCoverInput,
} from '@/lib/validations/catalog';

export type { GoogleBookSearchResult } from '@/lib/validations/google-books';
import {
  searchGoogleBooksSchema,
  type GoogleBookSearchResult,
} from '@/lib/validations/google-books';

export type CreateBookActionResult = Awaited<
  ReturnType<typeof createBookWithCover>
>;

function formString(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

async function formCover(formData: FormData) {
  const value = formData.get('cover');
  if (!(value instanceof File) || value.size === 0) return undefined;
  return {
    body: new Uint8Array(await value.arrayBuffer()),
    declaredType: value.type,
  };
}

export async function createBookAction(
  input: FormData | CreateBookWithCoverInput,
): Promise<CreateBookActionResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  const parsedInput: CreateBookWithCoverInput =
    input instanceof FormData
      ? {
          title: formString(input, 'title') ?? '',
          author: formString(input, 'author'),
          summary: formString(input, 'summary'),
          pageCount: formString(input, 'pageCount') ?? '',
          coverUrl: formString(input, 'coverUrl'),
          cover: await formCover(input),
        }
      : input;

  try {
    return await createBookWithCover(parsedInput);
  } catch (error) {
    console.error('createBookAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to create book.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export type UpdateBookActionResult = Awaited<
  ReturnType<typeof updateBookWithCover>
>;

export async function updateBookAction(
  input: FormData | UpdateBookWithCoverInput,
): Promise<UpdateBookActionResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  let parsedInput: UpdateBookWithCoverInput;
  if (input instanceof FormData) {
    const stringValue = (name: string) => formString(input, name);
    parsedInput = {
      bookId: stringValue('bookId') ?? '',
      title: stringValue('title') ?? '',
      author: stringValue('author'),
      summary: stringValue('summary'),
      pageCount: stringValue('pageCount') ?? '',
      coverUrl: stringValue('coverUrl'),
      cover: await formCover(input),
    };
  } else {
    parsedInput = input;
  }

  try {
    return await updateBookWithCover(parsedInput);
  } catch (error) {
    console.error('updateBookAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to update book.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export async function deleteBookAction(input: {
  bookId: string;
}): Promise<DeleteBookResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  try {
    return await deleteBook(input);
  } catch (error) {
    console.error('deleteBookAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to delete book.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export async function archiveCatalogSlotAction(input: {
  bookId: string;
}): Promise<ArchiveCatalogSlotResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  try {
    return await archiveCatalogSlot(input);
  } catch (error) {
    console.error('archiveCatalogSlotAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to archive catalog slot.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export type ReorderCatalogSlotsActionResult = ActionResult<{
  fromSlot: number;
  toSlot: number;
  movedSlotsCount: number;
}>;

export type ReorderBooksActionResult = ActionResult<{
  orderedIds: string[];
  sequenceOrders: number[];
}>;

export async function reorderCatalogSlotsAction(
  input: unknown,
): Promise<ReorderCatalogSlotsActionResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  const parsed = reorderSlotsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: zodErrorToFieldErrors(parsed.error) };
  }

  try {
    return await reorderCatalogSlots(parsed.data);
  } catch (error) {
    console.error('reorderCatalogSlotsAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to reorder catalog slots.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export async function reorderBooksAction(
  orderedIds: string[],
): Promise<ReorderBooksActionResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  const parsed = reorderBooksSchema.safeParse({ orderedIds });
  if (!parsed.success) {
    return { ok: false, errors: zodErrorToFieldErrors(parsed.error) };
  }

  try {
    return await reorderBooks(parsed.data);
  } catch (error) {
    console.error('reorderBooksAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to reorder books.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export type GetCatalogActionResult = ActionResult<PaginatedCatalogResult>;

export async function getCatalogAction(
  input?: GetCatalogInput,
): Promise<GetCatalogActionResult> {
  try {
    return await getCatalog(input);
  } catch (error) {
    console.error('getCatalogAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'form',
          message: 'Failed to load catalog.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}

export type SearchGoogleBooksActionResult = ActionResult<
  GoogleBookSearchResult[]
>;

export async function searchGoogleBooksAction(
  input: unknown,
): Promise<SearchGoogleBooksActionResult> {
  try {
    await requireSuperAdmin();
  } catch (error) {
    if (error instanceof AuthzError) {
      return { ok: false, errors: [authzErrorToFieldError(error)] };
    }
    throw error;
  }

  const parsed = searchGoogleBooksSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: zodErrorToFieldErrors(parsed.error) };
  }

  try {
    const results = await searchGoogleBooks(parsed.data.query);
    return { ok: true, data: results };
  } catch (error) {
    console.error('searchGoogleBooksAction error:', error);
    return {
      ok: false,
      errors: [
        {
          field: 'query',
          message: 'Failed to search Google Books.',
          code: 'INTERNAL_ERROR',
        },
      ],
    };
  }
}
