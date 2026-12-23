import { describe, expect, it } from 'vitest';

import {
  REFLECTION_LIMITS,
  createReflectionSchema,
  reflectionHistoryQuerySchema,
} from '@/lib/validations/reflections';

const VALID_BOOK_ID = '11111111-1111-4111-8111-111111111111';

describe('createReflectionSchema', () => {
  it('accepts valid input and defaults visibility to private', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: '  Patience in hardship  ',
      content: '  Reading these pages reminded me to stay steady.  ',
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data).toEqual({
      bookId: VALID_BOOK_ID,
      title: 'Patience in hardship',
      content: 'Reading these pages reminded me to stay steady.',
      visibility: 'private',
    });
  });

  it('accepts explicit public visibility', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: 'Lesson from chapter 3',
      content: 'Consistency matters more than speed.',
      visibility: 'public',
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.visibility).toBe('public');
  });

  it('strips client-supplied identity, scope, source, and attendance fields', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: 'My note',
      content: 'Reflection content',
      visibility: 'private',
      profileId: '22222222-2222-4222-8222-222222222222',
      userId: '33333333-3333-4333-8333-333333333333',
      batchId: '44444444-4444-4444-8444-444444444444',
      paceGroupId: '55555555-5555-4555-8555-555555555555',
      source: 'telegram_import',
      attendanceNumber: 5,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data).toEqual({
      bookId: VALID_BOOK_ID,
      title: 'My note',
      content: 'Reflection content',
      visibility: 'private',
    });
    expect('profileId' in result.data).toBe(false);
    expect('userId' in result.data).toBe(false);
    expect('batchId' in result.data).toBe(false);
    expect('paceGroupId' in result.data).toBe(false);
    expect('source' in result.data).toBe(false);
    expect('attendanceNumber' in result.data).toBe(false);
  });

  it('rejects empty or whitespace-only title and content', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: '   ',
      content: '\n\t  ',
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const flattened = result.error.flatten();
    expect(flattened.fieldErrors.title?.length).toBeGreaterThan(0);
    expect(flattened.fieldErrors.content?.length).toBeGreaterThan(0);
  });

  it('rejects invalid bookId and invalid visibility', () => {
    const result = createReflectionSchema.safeParse({
      bookId: 'not-a-uuid',
      title: 'Valid title',
      content: 'Valid content',
      visibility: 'friends_only',
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const flattened = result.error.flatten();
    expect(flattened.fieldErrors.bookId?.length).toBeGreaterThan(0);
    expect(flattened.fieldErrors.visibility?.length).toBeGreaterThan(0);
  });

  it('preserves supported Telegram HTML formatting and strips unsafe tags or attributes', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: 'Rich reflection',
      content:
        '<b>Steady</b> <i>reflection</i> <blockquote>quote</blockquote><tg-spoiler>secret</tg-spoiler><script>alert(1)</script><a href="javascript:alert(1)">bad</a> <a href="https://example.com">good</a>',
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data.content).toBe(
      '<b>Steady</b> <i>reflection</i> <blockquote>quote</blockquote><tg-spoiler>secret</tg-spoiler><a>bad</a> <a href="https://example.com">good</a>',
    );
  });

  it('rejects rich text that has no visible text after sanitization', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: 'Valid title',
      content: '<b>   </b><script>alert(1)</script>',
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.flatten().fieldErrors.content?.length).toBeGreaterThan(
      0,
    );
  });

  it('rejects title and content exceeding configured maximum lengths', () => {
    const result = createReflectionSchema.safeParse({
      bookId: VALID_BOOK_ID,
      title: 'a'.repeat(REFLECTION_LIMITS.TITLE_MAX_LENGTH + 1),
      content: 'b'.repeat(REFLECTION_LIMITS.CONTENT_MAX_LENGTH + 1),
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const flattened = result.error.flatten();
    expect(flattened.fieldErrors.title?.length).toBeGreaterThan(0);
    expect(flattened.fieldErrors.content?.length).toBeGreaterThan(0);
  });
});

describe('reflectionHistoryQuerySchema', () => {
  it('applies safe defaults when omitted', () => {
    const result = reflectionHistoryQuerySchema.safeParse({});

    expect(result.success).toBe(true);
    if (!result.success) return;

    expect(result.data).toEqual({
      visibility: 'all',
      page: 1,
      limit: REFLECTION_LIMITS.DEFAULT_HISTORY_LIMIT,
    });
  });

  it('treats empty or "all" bookId as undefined', () => {
    const emptyRes = reflectionHistoryQuerySchema.safeParse({ bookId: '' });
    const allRes = reflectionHistoryQuerySchema.safeParse({ bookId: 'all' });

    expect(emptyRes.success).toBe(true);
    expect(allRes.success).toBe(true);
    if (emptyRes.success) expect(emptyRes.data.bookId).toBeUndefined();
    if (allRes.success) expect(allRes.data.bookId).toBeUndefined();
  });

  it('rejects unbounded limit above MAX_HISTORY_LIMIT and non-positive page', () => {
    const result = reflectionHistoryQuerySchema.safeParse({
      page: 0,
      limit: REFLECTION_LIMITS.MAX_HISTORY_LIMIT + 1,
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const flattened = result.error.flatten();
    expect(flattened.fieldErrors.page?.length).toBeGreaterThan(0);
    expect(flattened.fieldErrors.limit?.length).toBeGreaterThan(0);
  });
});
