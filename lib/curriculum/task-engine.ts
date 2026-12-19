import { proposeRange } from '@/lib/curriculum/page-math';
import type { PageRange } from '@/lib/curriculum/types';

export interface TaskBankIdentity {
  bookId: string;
  pace: number;
  step: number;
}

export interface TaskBankTemplate<TContent = string> extends TaskBankIdentity {
  content: TContent;
  range: PageRange;
}

export type TaskSource<TContent> =
  | { mode: 'pioneer'; bankKey: string }
  | {
      mode: 'follower';
      bankKey: string;
      template: TaskBankTemplate<TContent>;
    };

export function nextRange(
  lastEnd: number,
  minPages: number,
  maxPages: number,
  pageCount: number,
  delta = 0,
): PageRange | null {
  if (!Number.isInteger(lastEnd) || lastEnd < 0) {
    throw new RangeError('lastEnd must be a non-negative integer.');
  }

  return proposeRange({
    cursor: lastEnd,
    minPages,
    maxPages,
    pageCount,
    delta,
  });
}

export function bankKey(bookId: string, pace: number, step: number): string {
  if (!bookId.trim()) {
    throw new Error('bookId is required.');
  }
  if (!Number.isInteger(pace) || pace < 1) {
    throw new RangeError('pace must be a positive integer.');
  }
  if (!Number.isInteger(step) || step < 1) {
    throw new RangeError('step must be a positive integer.');
  }

  return `${bookId}:${pace}:${step}`;
}

export function resolveTaskSource<TContent>(
  identity: TaskBankIdentity,
  template: TaskBankTemplate<TContent> | null | undefined,
): TaskSource<TContent> {
  const key = bankKey(identity.bookId, identity.pace, identity.step);

  if (
    !template ||
    bankKey(template.bookId, template.pace, template.step) !== key
  ) {
    return { mode: 'pioneer', bankKey: key };
  }

  return { mode: 'follower', bankKey: key, template };
}

export function isPioneerTask<TContent>(
  identity: TaskBankIdentity,
  template: TaskBankTemplate<TContent> | null | undefined,
): boolean {
  return resolveTaskSource(identity, template).mode === 'pioneer';
}
