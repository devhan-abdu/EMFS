'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, LockKeyhole, Send } from 'lucide-react';

import {
  createReflectionAction,
  type CreateReflectionActionState,
} from '@/actions/reflections';
import type { EligibleReflectionBook } from '@/lib/services/reflections';
import {
  REFLECTION_LIMITS,
  type ReflectionVisibility,
} from '@/lib/validations/reflections';
import { PageHeader } from '@/components/shared/page-layout';
import RichTextEditor from '@/components/shared/rich-text-editor';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ReflectionFormProps {
  books: EligibleReflectionBook[];
  batchName: string;
  paceGroupName: string;
  defaultBookId?: string;
}

export function ReflectionForm({
  books,
  batchName,
  paceGroupName,
  defaultBookId,
}: ReflectionFormProps) {
  const initialBookId =
    defaultBookId ??
    books.find((book) => book.isCurrent)?.id ??
    books[0]?.id ??
    '';

  const [formKey, setFormKey] = React.useState(0);
  const [selectedBookId, setSelectedBookId] = React.useState(initialBookId);
  const [visibility, setVisibility] =
    React.useState<ReflectionVisibility>('private');
  const [content, setContent] = React.useState('');

  const [state, formAction, isPending] = useActionStateLike(
    createReflectionAction,
  );

  const resetForAnother = () => {
    setFormKey((k) => k + 1);
    setSelectedBookId(initialBookId);
    setVisibility('private');
    setContent('');
  };

  if (books.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={`${batchName} · ${paceGroupName}`}
          title="Write a reflection"
          description="No books are currently assigned to your pace group yet."
        />
        <Card className="card-soft">
          <CardContent className="space-y-4 p-6">
            <p className="text-sm text-muted-foreground">
              Once your pace group has an active or published reading book, you
              will be able to write reflections here.
            </p>
            <Button asChild variant="outline" className="min-h-11">
              <Link href="/me/reflections">
                <ArrowLeft className="size-4" />
                Back to reflections
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-4">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="min-h-11 px-2 text-muted-foreground"
        >
          <Link href="/me/reflections">
            <ArrowLeft className="size-4" />
            Back to reflections
          </Link>
        </Button>

        <PageHeader
          eyebrow={`${batchName} · ${paceGroupName}`}
          title="Write a reflection"
          description="Capture what stayed with you from your reading. Personal reflections stay private to you."
        />
      </div>

      {state?.ok && state.data ? (
        <Card className="card-soft">
          <CardContent className="space-y-6 p-6 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-teal/15 text-teal-foreground">
              <Check className="size-6" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-foreground">
                Reflection saved
              </h2>
              <p className="text-sm text-muted-foreground">
                {state.data.visibility === 'private'
                  ? 'Private · Only visible to you.'
                  : 'Public · Saved to your reflection history.'}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button asChild className="min-h-11">
                <Link href="/me/reflections">View reflection history</Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={resetForAnother}
              >
                Write another
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="card-soft">
          <CardContent className="p-6">
            <form key={formKey} action={formAction} className="space-y-6">
              {state?.errors?.formErrors &&
              state.errors.formErrors.length > 0 ? (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
                >
                  {state.errors.formErrors[0]}
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="reflection-book">Book</Label>
                <input type="hidden" name="bookId" value={selectedBookId} />
                <Select
                  value={selectedBookId}
                  onValueChange={(value) => {
                    if (value) setSelectedBookId(value);
                  }}
                  disabled={isPending}
                >
                  <SelectTrigger
                    id="reflection-book"
                    aria-label="Select book"
                    aria-invalid={Boolean(
                      state?.errors?.fieldErrors?.bookId?.[0],
                    )}
                    aria-describedby={
                      state?.errors?.fieldErrors?.bookId?.[0]
                        ? 'reflection-book-error'
                        : undefined
                    }
                    className="min-h-11 w-full text-base md:text-sm"
                  >
                    <SelectValue placeholder="Choose a book" />
                  </SelectTrigger>
                  <SelectContent>
                    {books.map((book) => (
                      <SelectItem key={book.id} value={book.id}>
                        {book.title}
                        {book.isCurrent ? ' (Current)' : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {state?.errors?.fieldErrors?.bookId?.[0] ? (
                  <p
                    id="reflection-book-error"
                    className="text-xs text-destructive"
                  >
                    {state.errors.fieldErrors.bookId[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="reflection-title">Title</Label>
                <Input
                  id="reflection-title"
                  name="title"
                  defaultValue={state?.fields?.title ?? ''}
                  maxLength={REFLECTION_LIMITS.TITLE_MAX_LENGTH}
                  placeholder="What stayed with you?"
                  required
                  disabled={isPending}
                  aria-invalid={Boolean(state?.errors?.fieldErrors?.title?.[0])}
                  aria-describedby={
                    state?.errors?.fieldErrors?.title?.[0]
                      ? 'reflection-title-error'
                      : undefined
                  }
                  className="min-h-11 text-base md:text-sm"
                />
                {state?.errors?.fieldErrors?.title?.[0] ? (
                  <p
                    id="reflection-title-error"
                    className="text-xs text-destructive"
                  >
                    {state.errors.fieldErrors.title[0]}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label id="reflection-content-label">My reflection</Label>
                <input type="hidden" name="content" value={content} />
                <div
                  role="group"
                  aria-labelledby="reflection-content-label"
                  aria-describedby={
                    state?.errors?.fieldErrors?.content?.[0]
                      ? 'reflection-content-error'
                      : 'reflection-content-hint'
                  }
                >
                  <RichTextEditor
                    value={content}
                    onChange={setContent}
                    readOnly={isPending}
                    maxLength={REFLECTION_LIMITS.CONTENT_TEXT_MAX_LENGTH}
                  />
                </div>
                <p
                  id="reflection-content-hint"
                  className="text-xs text-muted-foreground"
                >
                  Select text to format with bold, italic, underline, quotes, or
                  links.
                </p>
                {state?.errors?.fieldErrors?.content?.[0] ? (
                  <p
                    id="reflection-content-error"
                    className="text-xs text-destructive"
                  >
                    {state.errors.fieldErrors.content[0]}
                  </p>
                ) : null}
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-foreground">
                  Visibility
                </legend>
                <input type="hidden" name="visibility" value={visibility} />
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    aria-pressed={visibility === 'private'}
                    variant={visibility === 'private' ? 'secondary' : 'outline'}
                    disabled={isPending}
                    className="min-h-11"
                    onClick={() => setVisibility('private')}
                  >
                    <LockKeyhole className="size-4" />
                    Only me
                  </Button>
                  <Button
                    type="button"
                    aria-pressed={visibility === 'public'}
                    variant={visibility === 'public' ? 'secondary' : 'outline'}
                    disabled={isPending}
                    className="min-h-11"
                    onClick={() => setVisibility('public')}
                  >
                    <Send className="size-4" />
                    Public
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {visibility === 'private'
                    ? 'Private reflections are visible only to you and never count toward attendance.'
                    : 'Public visibility marks this reflection as shareable in your history. Nothing is sent automatically to Telegram.'}
                </p>
                {state?.errors?.fieldErrors?.visibility?.[0] ? (
                  <p className="text-xs text-destructive">
                    {state.errors.fieldErrors.visibility[0]}
                  </p>
                ) : null}
              </fieldset>

              <Button
                type="submit"
                disabled={isPending}
                className="min-h-11 w-full"
              >
                <Check className="size-4" />
                {isPending ? 'Saving reflection…' : 'Save reflection'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function useActionStateLike(
  action: (
    prevState: CreateReflectionActionState,
    formData: FormData,
  ) => Promise<CreateReflectionActionState>,
) {
  return React.useActionState<CreateReflectionActionState, FormData>(
    action,
    null,
  );
}
