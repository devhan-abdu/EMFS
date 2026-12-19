import { describe, expect, it } from 'vitest';

import { parseImportConfig } from '../lib/services/telegram-import/config';
import {
  extractTaskMessages,
  flattenText,
  loadChatMessages,
  type RawMessage,
} from '../lib/services/telegram-import/parse-export';
import {
  matchBook,
  parsePageRange,
} from '../lib/services/telegram-import/parse-caption';
import { buildImportPlan } from '../lib/services/telegram-import/plan';

const config = parseImportConfig({
  batch: 'Batch 1',
  allowedSenderIds: ['user1'],
  topics: [
    { rootId: 2, paceGroup: 'Ten', maxPages: 10 },
    { rootId: 4, paceGroup: 'Twenty', maxPages: 20 },
  ],
  books: [
    { title: 'Think Again', aliases: ['think again'], pageCount: 336 },
    { title: 'Dopamine Nation', aliases: ['dopamine nation book'] },
    { title: 'Think and Grow Rich', aliases: [] },
  ],
});

// 2026-11-26 07:00:00 UTC = 10:00 in Addis Ababa
const DAY = 1795676400;

let nextId = 10;
function photo(
  over: Partial<RawMessage> & Record<string, unknown>,
): RawMessage {
  return {
    id: nextId++,
    type: 'message',
    from_id: 'user1',
    date_unixtime: String(DAY),
    photo: `photos/photo_${nextId}.jpg`,
    text: '',
    text_entities: [],
    ...over,
  } as RawMessage;
}

const topicMessages: RawMessage[] = [
  { id: 2, type: 'service', action: 'topic_created', title: 'Ten pages' },
  { id: 4, type: 'service', action: 'topic_created', title: 'Twenty pages' },
];

describe('flattenText', () => {
  it('rebuilds text from entities', () => {
    expect(
      flattenText({
        text_entities: [
          { type: 'plain', text: 'Think Again ' },
          { type: 'bold', text: 'pages 1-10' },
        ],
      }),
    ).toBe('Think Again pages 1-10');
  });

  it('falls back to a string or mixed-array text', () => {
    expect(flattenText({ text: ' hello ' })).toBe('hello');
    expect(flattenText({ text: ['a ', { type: 'bold', text: 'b' }] })).toBe(
      'a b',
    );
  });
});

describe('loadChatMessages', () => {
  it('reads a single-chat export', () => {
    const out = loadChatMessages({ name: 'Group', messages: topicMessages });
    expect(out.chatName).toBe('Group');
    expect(out.messages).toHaveLength(2);
  });

  it('requires --chat when a full export has several chats', () => {
    const json = {
      chats: {
        list: [
          { name: 'A', messages: [] },
          { name: 'B', messages: topicMessages },
        ],
      },
    };
    expect(() => loadChatMessages(json)).toThrow(/--chat/);
    expect(loadChatMessages(json, 'B').messages).toHaveLength(2);
  });
});

describe('extractTaskMessages', () => {
  const opts = { allowedSenderIds: ['user1'], configuredRootIds: [2, 4] };

  it('assigns topics by following the reply chain and keeps only image posts', () => {
    const first = photo({ reply_to_message_id: 2, text: 'Think Again 1-10' });
    const reply = photo({
      reply_to_message_id: first.id, // a reply to a message inside topic 2
      date_unixtime: String(DAY + 600),
    });
    const text = {
      id: 90,
      type: 'message',
      from_id: 'user1',
      reply_to_message_id: 2,
      text: 'just chat',
    } as RawMessage;
    const bot = photo({ reply_to_message_id: 2, from_id: 'bot' });
    const general = photo({}); // no reply -> General topic

    const out = extractTaskMessages(
      [...topicMessages, first, reply, text, bot, general],
      opts,
    );
    expect(out.tasks.map((t) => t.topicRootId)).toEqual([2, 2]);
    expect(out.skipped.map((s) => s.reason).sort()).toEqual([
      'not inside a known topic',
      'sender not in allowedSenderIds',
    ]);
  });

  it('groups photos posted seconds apart into one album task', () => {
    const a = photo({ reply_to_message_id: 4, text: 'Think Again 1-20' });
    const b = photo({
      reply_to_message_id: 4,
      date_unixtime: String(DAY + 1),
    });
    const later = photo({
      reply_to_message_id: 4,
      date_unixtime: String(DAY + 3600),
    });
    const out = extractTaskMessages([...topicMessages, a, b, later], opts);
    expect(out.tasks).toHaveLength(2);
    expect(out.tasks[0].messageIds).toEqual([a.id, b.id]);
    expect(out.tasks[0].caption).toBe('Think Again 1-20');
    expect(out.tasks[0].imagePaths).toHaveLength(2);
  });

  it('flags images that the export did not download', () => {
    const m = photo({
      reply_to_message_id: 2,
      photo: '(File not included. Change data exporting settings to download.)',
      text: 'Think Again 1-10',
    });
    const out = extractTaskMessages([...topicMessages, m], opts);
    expect(out.tasks[0].imagePaths).toEqual([]);
    expect(out.tasks[0].missingImages).toBe(1);
  });
});

describe('matchBook', () => {
  it('matches by alias or title, ignoring case and punctuation', () => {
    const m = matchBook('📚 THINK AGAIN, pages 1-10', config.books);
    expect(m.kind === 'matched' && m.book.title).toBe('Think Again');
  });

  it('does not confuse a book with a shorter name inside another', () => {
    const m = matchBook('Think and Grow Rich p. 1-10', config.books);
    expect(m.kind === 'matched' && m.book.title).toBe('Think and Grow Rich');
  });

  it('matches the "book" alias form', () => {
    const m = matchBook('Dopamine Nation book 1-10', config.books);
    expect(m.kind === 'matched' && m.book.title).toBe('Dopamine Nation');
  });

  it('reports none and ambiguous instead of guessing', () => {
    expect(matchBook('Atomic Habits 1-10', config.books).kind).toBe('none');
    expect(
      matchBook('Think Again and Dopamine Nation book', config.books).kind,
    ).toBe('ambiguous');
  });
});

describe('parsePageRange', () => {
  it.each([
    ['pages 21-30', 21, 30],
    ['Page 21 to 30', 21, 30],
    ['p. 21–30', 21, 30],
    ['ገጽ 21-30', 21, 30],
    ['Think Again 21 - 30', 21, 30],
  ])('parses %s', (caption, startPage, endPage) => {
    expect(parsePageRange(caption)).toEqual({ startPage, endPage });
  });

  it('ignores dates and bad ranges', () => {
    expect(parsePageRange('2026-11-26 good morning')).toBeNull();
    expect(parsePageRange('pages 30-21')).toBeNull();
    expect(parsePageRange('no numbers')).toBeNull();
  });
});

describe('buildImportPlan', () => {
  function task(
    topicRootId: number,
    caption: string,
    dayOffset: number,
    extra: Record<string, unknown> = {},
  ) {
    return {
      messageIds: [nextId++],
      topicRootId,
      senderId: 'user1',
      unixTime: DAY + dayOffset * 86400,
      caption,
      imagePaths: ['photos/a.jpg'],
      missingImages: 0,
      ...extra,
    };
  }

  it('numbers steps per book and days per pace group, in posting order', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Think Again pages 11-20', 1),
        task(2, 'Think Again pages 1-10', 0),
        task(4, 'Think Again pages 1-20', 0),
      ],
      config,
    );
    const ten = plan.tasks.filter((t) => t.paceGroup === 'Ten');
    expect(
      ten.map((t) => [t.stepNumber, t.batchDayNumber, t.startPage]),
    ).toEqual([
      [1, 1, 1],
      [2, 2, 11],
    ]);
    expect(plan.tasks.every((t) => t.status === 'ok')).toBe(true);
    expect(ten[0].scheduledDate).toBe('2026-11-26');
  });

  it('restarts step numbers for each book', () => {
    const plan = buildImportPlan(
      [task(2, 'Think Again 1-10', 0), task(2, 'Dopamine Nation book 1-10', 1)],
      config,
    );
    expect(plan.tasks.map((t) => [t.bookTitle, t.stepNumber])).toEqual([
      ['Think Again', 1],
      ['Dopamine Nation', 1],
    ]);
  });

  it('skips rather than guesses: unknown book, no range, too long, past end, duplicate date', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Atomic Habits 1-10', 0),
        task(2, 'Think Again good morning', 1),
        task(2, 'Think Again 1-25', 2),
        task(2, 'Think Again 331-340', 3),
        task(2, 'Think Again 1-10', 3, { unixTime: DAY + 3 * 86400 + 60 }),
      ],
      config,
    );
    expect(
      plan.tasks.map((t) => t.issues.find((i) => i.level === 'error')?.code),
    ).toEqual([
      'BOOK_NOT_FOUND',
      'RANGE_MISSING',
      'RANGE_TOO_LONG',
      'RANGE_PAST_BOOK_END',
      'DUPLICATE_DATE',
    ]);
    expect(plan.tasks.every((t) => t.status === 'skip')).toBe(true);
  });

  it('warns on gaps and can infer a missing range when asked', () => {
    const gap = buildImportPlan(
      [task(2, 'Think Again 1-10', 0), task(2, 'Think Again 21-30', 1)],
      config,
    );
    expect(gap.tasks[1].status).toBe('ok');
    expect(gap.tasks[1].issues[0].code).toBe('RANGE_NOT_CONTIGUOUS');

    const inferred = buildImportPlan(
      [task(2, 'Think Again 1-10', 0), task(2, 'Think Again day two', 1)],
      config,
      { allowInferredRanges: true },
    );
    expect(inferred.tasks[1]).toMatchObject({
      status: 'ok',
      startPage: 11,
      endPage: 20,
      rangeSource: 'inferred',
    });
  });

  it('reports missing images and tasks in topics outside the config', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Think Again 1-10', 0, { imagePaths: [], missingImages: 1 }),
        task(99, 'Think Again 1-10', 0),
      ],
      config,
    );
    expect(plan.tasks[0].issues[0].code).toBe('IMAGE_NOT_EXPORTED');
    expect(plan.unmappedTopics.get(99)).toBe(1);
  });
});
