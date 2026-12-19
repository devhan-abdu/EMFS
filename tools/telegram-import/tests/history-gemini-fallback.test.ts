import { describe, expect, it, vi } from 'vitest';

import { parseImportConfig } from '../config';
import {
  parseHistoryMessagesWithGemini,
  type HistoryGeminiGenerateRequest,
} from '../history-gemini-fallback';
import type { HistoryAiCandidate } from '../history-parser';

const config = parseImportConfig({
  batch: 'Batch 2',
  topics: [
    { paceGroup: '20-30 Pages', minPages: 20, maxPages: 30, exportDir: '2030' },
  ],
  books: [{ order: 1, title: 'The Psychology of Money' }],
});

function candidate(
  overrides: Partial<HistoryAiCandidate> = {},
): HistoryAiCandidate {
  return {
    batchName: 'Batch 2',
    paceGroup: '20-30 Pages',
    topicKey: -1,
    telegramChatId: '-100123',
    telegramMessageId: 10,
    senderId: 'user123',
    senderName: 'Reader',
    postedAt: new Date('2026-12-01T10:00:00Z'),
    content:
      'Attendance 2\nThe Psychology of Money taught me to plan carefully.',
    isConfirmedTaskPoster: false,
    ...overrides,
  };
}

function response(
  id: number,
  overrides: Record<string, unknown> = {},
): string {
  return JSON.stringify({ results: [responseResult(id, overrides)] });
}

function responseResult(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    kind: 'member_reflection',
    bookTitle: 'The Psychology of Money',
    bookEvidence: 'The Psychology of Money',
    attendanceNumber: 2,
    attendanceEvidence: 'Attendance 2',
    confidence: 0.99,
    ...overrides,
  };
}

function responseFor(contents: string): string {
  const messages = JSON.parse(contents) as Array<{ id: number }>;
  return JSON.stringify({
    results: messages.map(({ id }) => responseResult(id)),
  });
}

function generateWith(text: string) {
  return vi.fn(
    async (request: HistoryGeminiGenerateRequest): Promise<{ text: string }> => {
      expect(request.config.temperature).toBe(0.1);
      return { text };
    },
  );
}

describe('Telegram history Gemini fallback', () => {
  it('accepts a reflection only when its book and attendance are evidenced verbatim', async () => {
    const generate = generateWith(response(10));
    const [result] = await parseHistoryMessagesWithGemini(
      [candidate()],
      config,
      { generate },
    );

    expect(result).toMatchObject({
      kind: 'member_reflection',
      bookTitle: 'The Psychology of Money',
      attendanceNumber: 2,
      accepted: true,
      rejectionReason: null,
    });
    expect(generate).toHaveBeenCalledOnce();
    const sentMessages = JSON.parse(
      generate.mock.calls[0][0].contents,
    ) as Array<Record<string, unknown>>;
    expect(sentMessages[0]).not.toHaveProperty('senderId');
    expect(sentMessages[0]).not.toHaveProperty('senderName');
    expect(sentMessages[0].text).toBe(candidate().content);
  });

  it('rejects unsupported attendance numbers instead of treating them as progress', async () => {
    const generate = generateWith(
      response(10, {
        attendanceNumber: 5,
        attendanceEvidence: 'Attendance 2',
      }),
    );
    const [result] = await parseHistoryMessagesWithGemini(
      [candidate()],
      config,
      { generate },
    );

    expect(result.accepted).toBe(false);
    expect(result.rejectionReason).toMatch(/could not be verified/);
  });

  it('does not let a member post create pace-admin attendance evidence', async () => {
    const generate = generateWith(
      response(10, {
        kind: 'group_attendance',
      }),
    );
    const [result] = await parseHistoryMessagesWithGemini(
      [candidate()],
      config,
      { generate },
    );

    expect(result.accepted).toBe(false);
    expect(result.rejectionReason).toMatch(/confirmed task-poster role/);
  });

  it('accepts group attendance only from a confirmed task poster', async () => {
    const generate = generateWith(
      response(10, {
        kind: 'group_attendance',
      }),
    );
    const [result] = await parseHistoryMessagesWithGemini(
      [candidate({ isConfirmedTaskPoster: true })],
      config,
      { generate },
    );

    expect(result).toMatchObject({
      kind: 'group_attendance',
      accepted: true,
      attendanceNumber: 2,
    });
  });

  it('does not pause after successful batches', async () => {
    const generate = vi.fn(async (request: HistoryGeminiGenerateRequest) => ({
      text: responseFor(request.contents),
    }));
    const wait = vi.fn(async () => {});
    const candidates = Array.from({ length: 26 }, (_, index) =>
      candidate({ telegramMessageId: index + 10 }),
    );

    const results = await parseHistoryMessagesWithGemini(
      candidates,
      config,
      { generate, wait },
    );

    expect(results).toHaveLength(26);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(wait).not.toHaveBeenCalled();
  });

  it('splits a batch after malformed JSON and recovers each smaller batch', async () => {
    const generate = vi.fn(async (request: HistoryGeminiGenerateRequest) => {
      const inputs = JSON.parse(request.contents) as Array<{ id: number }>;
      return {
        text:
          inputs.length > 1
            ? '{"results": ['
            : responseFor(request.contents),
      };
    });

    const results = await parseHistoryMessagesWithGemini(
      [candidate(), candidate({ telegramMessageId: 11 })],
      config,
      { generate, wait: vi.fn(async () => {}) },
    );

    expect(results).toHaveLength(2);
    expect(results.every((result) => result.accepted)).toBe(true);
    expect(generate).toHaveBeenCalledTimes(5);
  });
});
