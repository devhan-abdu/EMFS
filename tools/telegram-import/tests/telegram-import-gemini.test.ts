import { describe, expect, it, vi } from 'vitest';

import { parseImportConfig } from '../config';
import {
  buildGeminiSystemInstruction,
  parseMessagesWithGemini,
  type GeminiFallbackInput,
  type GeminiGenerateRequest,
} from '../gemini-fallback';

const config = parseImportConfig({
  batch: 'Batch 1',
  topics: [
    { paceGroup: 'Kutwat Nur', minPages: 5, maxPages: 5, exportDir: 'kutwat' },
    {
      paceGroup: 'Hirastul Fedila',
      minPages: 20,
      maxPages: 20,
      exportDir: 'hirastul',
    },
  ],
  books: [
    {
      order: 1,
      title: 'The Art of Thinking Clearly',
      aliases: ['the art of thinking clearly book'],
    },
  ],
});

function input(id: number, overrides: Partial<GeminiFallbackInput> = {}) {
  return {
    id,
    paceGroup: 'Kutwat Nur',
    text: `Day ${id}, page 221 to 225`,
    date: `2026-11-${String(id).padStart(2, '0')}`,
    sender: 'redacted',
    ...overrides,
  };
}

function responseFor(requestContents: string) {
  const messages = JSON.parse(requestContents) as GeminiFallbackInput[];
  return {
    text: JSON.stringify({
      results: messages.map((message) => ({
        id: message.id,
        paceGroup: message.paceGroup,
        isTask: true,
        reason: 'Explicit reading assignment and English page range.',
        bookTitle: 'The Art of Thinking Clearly',
        dayNumber: 38,
        startPage: 221,
        endPage: 225,
      })),
    }),
  };
}

describe('Gemini Telegram fallback', () => {
  it('passes the configured books and groups plus parser rules to systemInstruction', () => {
    const instruction = buildGeminiSystemInstruction(config);

    expect(instruction).toContain('Kutwat Nur');
    expect(instruction).toContain('The Art of Thinking Clearly');
    expect(instruction).toContain('page 221 to 225');
    expect(instruction).toContain('Never invent a book, day, page, or range');
    expect(instruction).toContain('use the highest valid English end page');
    expect(instruction).toContain('do not set isTask=false only because');
  });

  it('uses structured JSON output and batches requests at 25', async () => {
    const generate = vi.fn(async (request: GeminiGenerateRequest) =>
      responseFor(request.contents),
    );
    const wait = vi.fn(async () => {});
    const inputs = Array.from({ length: 26 }, (_, index) => input(index + 1));

    const results = await parseMessagesWithGemini(inputs, config, {
      generate,
      wait,
    });

    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls.map(([request]) => request.model)).toEqual([
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash-lite',
    ]);
    expect(
      generate.mock.calls.map(([request]) => request.config.responseMimeType),
    ).toEqual(['application/json', 'application/json']);
    const firstRequest = generate.mock.calls[0][0];
    expect(
      firstRequest.config.responseSchema.properties?.results?.items?.properties
        ?.bookTitle?.enum,
    ).toContain('The Art of Thinking Clearly');
    expect(
      generate.mock.calls.map(
        ([request]) =>
          (JSON.parse(request.contents) as GeminiFallbackInput[]).length,
      ),
    ).toEqual([25, 1]);
    expect(
      (JSON.parse(firstRequest.contents) as GeminiFallbackInput[])[0].sender,
    ).toBe('redacted');
    expect(wait).not.toHaveBeenCalled();
    expect(results).toHaveLength(26);
    expect(results[0]).toMatchObject({
      id: 1,
      isTask: true,
      bookTitle: 'The Art of Thinking Clearly',
      startPage: 221,
      endPage: 225,
    });
  });

  it('retries rate-limited batches and validates returned ids', async () => {
    const wait = vi.fn(async (ms: number) => {
      expect(ms).toBeGreaterThanOrEqual(3000);
      expect(ms).toBeLessThan(3500);
    });
    const generate = vi
      .fn()
      .mockRejectedValueOnce(
        Object.assign(new Error('rate limited'), { status: 429 }),
      )
      .mockImplementation(async (request: GeminiGenerateRequest) =>
        responseFor(request.contents),
      );

    const results = await parseMessagesWithGemini([input(7)], config, {
      generate,
      wait,
    });

    expect(generate).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledOnce();
    expect(results[0].id).toBe(7);

    await expect(
      parseMessagesWithGemini([input(8)], config, {
        generate: async () => ({
          text: JSON.stringify({
            results: [
              {
                id: 88,
                paceGroup: 'Kutwat Nur',
                isTask: false,
                reason: 'Unrelated.',
                bookTitle: null,
                dayNumber: null,
                startPage: null,
                endPage: null,
              },
            ],
          }),
        }),
      }),
    ).rejects.toThrow(/could not produce a valid response/);
  });

  it('splits a batch after malformed JSON and recovers its smaller batches', async () => {
    const generate = vi.fn(async (request: GeminiGenerateRequest) => {
      const inputs = JSON.parse(request.contents) as GeminiFallbackInput[];
      return inputs.length > 1
        ? { text: '{"results": [' }
        : responseFor(request.contents);
    });

    const results = await parseMessagesWithGemini(
      [input(4), input(5)],
      config,
      { generate, wait: vi.fn(async () => {}) },
    );

    expect(results).toHaveLength(2);
    expect(generate).toHaveBeenCalledTimes(5);
  });

  it('requires an API key unless the caller explicitly disables the fallback', async () => {
    await expect(
      parseMessagesWithGemini([input(1)], config, { apiKey: '' }),
    ).rejects.toThrow(/GEMINI_API_KEY is required/);
    await expect(
      parseMessagesWithGemini([], config, { apiKey: '' }),
    ).resolves.toEqual([]);
  });
});
