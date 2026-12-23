'use server';

import { revalidatePath } from 'next/cache';

import { AuthzError, requireSession } from '@/lib/auth/authorize';
import {
  ReflectionError,
  createReflectionForProfile,
} from '@/lib/services/reflections';
import {
  createReflectionSchema,
  type ReflectionVisibility,
} from '@/lib/validations/reflections';

export type CreateReflectionActionState = {
  ok: boolean;
  data?: {
    id: string;
    bookId: string;
    title: string | null;
    visibility: ReflectionVisibility;
    postedAt: string;
  };
  errors?: {
    formErrors: string[];
    fieldErrors: Record<string, string[]>;
  };
  fields?: {
    bookId?: string;
    title?: string;
    content?: string;
    visibility?: string;
  };
} | null;

function readStringField(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === 'string' ? value : undefined;
}

export async function createReflectionAction(
  _prevState: CreateReflectionActionState,
  formData: FormData,
): Promise<CreateReflectionActionState> {
  const raw = {
    bookId: readStringField(formData, 'bookId'),
    title: readStringField(formData, 'title'),
    content: readStringField(formData, 'content'),
    visibility: readStringField(formData, 'visibility'),
  };

  let currentUser;
  try {
    currentUser = await requireSession();
  } catch (error) {
    if (error instanceof AuthzError) {
      return {
        ok: false,
        errors: {
          formErrors: [error.message],
          fieldErrors: {},
        },
        fields: raw,
      };
    }

    return {
      ok: false,
      errors: {
        formErrors: ['You must be signed in.'],
        fieldErrors: {},
      },
      fields: raw,
    };
  }

  const parsed = createReflectionSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten(),
      fields: raw,
    };
  }

  try {
    const created = await createReflectionForProfile(
      currentUser.profile.id,
      parsed.data,
    );

    revalidatePath('/me/reflections');
    revalidatePath('/me/reflections/new');

    return {
      ok: true,
      data: {
        id: created.id,
        bookId: created.bookId,
        title: created.title,
        visibility: created.visibility,
        postedAt: created.postedAt.toISOString(),
      },
    };
  } catch (error) {
    if (error instanceof ReflectionError) {
      if (error.field) {
        return {
          ok: false,
          errors: {
            formErrors: [],
            fieldErrors: { [error.field]: [error.message] },
          },
          fields: raw,
        };
      }

      return {
        ok: false,
        errors: {
          formErrors: [error.message],
          fieldErrors: {},
        },
        fields: raw,
      };
    }

    return {
      ok: false,
      errors: {
        formErrors: [
          'Could not save your reflection right now. Please try again.',
        ],
        fieldErrors: {},
      },
      fields: raw,
    };
  }
}
