import { describe, expect, it } from 'vitest';

import { parseImportConfig, topicKey } from '../config';
import {
  extractTaskMessages,
  flattenText,
  loadChatMessages,
  messageToHtml,
  type RawMessage,
} from '../parse-export';
import {
  cleanTelegramText,
  extractLabeledAuthor,
  matchBook,
  parseBilingualPageRanges,
  parsePageRange,
  parseTaskDayNumber,
} from '../parse-caption';
import { buildImportPlan } from '../plan';
import { classifyReadingTask } from '../classify-task';
import { matchBookInCaption } from '../parse-caption';

const config = parseImportConfig({
  batch: 'Batch 1',
  allowedSenderIds: ['user1'],
  topics: [
    { rootId: 2, paceGroup: 'Ten', minPages: 1, maxPages: 10 },
    { rootId: 4, paceGroup: 'Twenty', minPages: 1, maxPages: 20 },
  ],
  books: [
    {
      order: 1,
      title: 'Think Again',
      aliases: ['think again'],
      pageCount: 336,
    },
    { order: 2, title: 'Dopamine Nation', aliases: ['dopamine nation book'] },
    { order: 3, title: 'Think and Grow Rich', aliases: [] },
    { order: 4, title: 'The Psychology of Money', aliases: [] },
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

describe('messageToHtml', () => {
  it('keeps formatting as Telegram HTML and escapes special characters', () => {
    expect(
      messageToHtml({
        text_entities: [
          { type: 'bold', text: 'Think Again' },
          { type: 'plain', text: ' pages 1-10 <read> & enjoy\n' },
          { type: 'italic', text: 'slowly' },
          {
            type: 'text_link',
            text: 'notes',
            href: 'https://x.com/?a=1&b="2"',
          },
          { type: 'hashtag', text: '#day1' },
        ],
      }),
    ).toBe(
      '<b>Think Again</b> pages 1-10 &lt;read&gt; &amp; enjoy\n<i>slowly</i>' +
        '<a href="https://x.com/?a=1&amp;b=&quot;2&quot;">notes</a>#day1',
    );
  });

  it('falls back to escaped plain text', () => {
    expect(messageToHtml({ text: 'a < b' })).toBe('a &lt; b');
  });
});

describe('parseImportConfig', () => {
  const base = {
    batch: 'B',
    allowedSenderIds: ['u'],
    topics: [{ paceGroup: 'G', minPages: 5, maxPages: 10, exportDir: 'g' }],
    books: [{ order: 1, title: 'A' }],
  };

  it('rejects repeated orders and titles, and topics with no source', () => {
    expect(() =>
      parseImportConfig({
        ...base,
        books: [
          { order: 1, title: 'A' },
          { order: 1, title: 'B' },
        ],
      }),
    ).toThrow(/order 1 is used twice/);
    expect(() =>
      parseImportConfig({
        ...base,
        books: [
          { order: 1, title: 'A' },
          { order: 2, title: 'a' },
        ],
      }),
    ).toThrow(/listed twice/);
    expect(() =>
      parseImportConfig({
        ...base,
        topics: [{ paceGroup: 'G', minPages: 5, maxPages: 10 }],
      }),
    ).toThrow(/exportDir or rootId/);
  });

  it('gives per-topic exports a negative key and combined topics their root id', () => {
    const c = parseImportConfig({
      ...base,
      topics: [
        { paceGroup: 'G', minPages: 5, maxPages: 10, exportDir: 'g' },
        { paceGroup: 'H', minPages: 20, maxPages: 30, rootId: 7 },
      ],
    });
    expect(topicKey(c.topics[0], 0)).toBe(-1);
    expect(topicKey(c.topics[1], 1)).toBe(7);
  });
});

describe('loadChatMessages', () => {
  it('reads a single-chat export', () => {
    const out = loadChatMessages({
      id: 3615236790,
      name: 'Group',
      type: 'public_supergroup',
      messages: topicMessages,
    });
    expect(out.chatName).toBe('Group');
    expect(out.chatTitle).toBe('Group');
    expect(out.chatId).toBe('3615236790');
    expect(out.chatType).toBe('public_supergroup');
    expect(out.messages).toHaveLength(2);
  });

  it('requires --chat when a full export has several chats', () => {
    const json = {
      chats: {
        list: [
          { name: 'A', messages: [] },
          {
            id: '3615236790',
            name: 'B',
            type: 'public_supergroup',
            messages: topicMessages,
          },
        ],
      },
    };
    expect(() => loadChatMessages(json)).toThrow(/--chat/);
    const out = loadChatMessages(json, 'B');
    expect(out.messages).toHaveLength(2);
    expect(out.chatId).toBe('3615236790');
    expect(out.chatTitle).toBe('B');
  });
});

describe('extractTaskMessages', () => {
  const opts = { allowedSenderIds: ['user1'], configuredRootIds: [2, 4] };

  it.each([
    [
      'Good morning readers\nBook= Think again\nAuthor=Adam Grant\nDay= 1\nPage number= 08_28',
      'reading_task',
    ],
    [
      '#4\nThink And Grow Rich\nChapter Four: Auto-Suggestion\nPages 55 to 71',
      'reading_task',
    ],
    [
      'Day 1\nThe Magic Of Thinking Big\nPreface\nWhat this book will do to you',
      'possible_reading_task',
    ],
    [
      'Day 2\nDopamine Nation book\nChapter One from page 13 - 26',
      'reading_task',
    ],
  ])('classifies text-only schedule format %#', (text, category) => {
    const message = {
      id: nextId++,
      type: 'message',
      from_id: 'someone-else',
      date_unixtime: String(DAY),
      reply_to_message_id: 2,
      text,
    } as RawMessage;
    const out = extractTaskMessages([...topicMessages, message], {
      ...opts,
      singleTopicKey: -1,
      minTaskScore: 1,
    });
    expect(out.tasks).toHaveLength(1);
    expect(out.tasks[0].classification).toBe(category);
  });

  it('assigns topics by reply chain and classifies text without sender filtering', () => {
    const first = photo({
      reply_to_message_id: 2,
      text: 'Day 3\nBook: Think Again\nPages 1 to 10',
    });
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
    expect(out.tasks.map((t) => t.topicRootId)).toEqual([2]);
    expect(out.skipped.map((s) => s.reason).sort()).toEqual([
      'not inside a known topic',
      'text is not a reading task',
      'text is not a reading task',
      'text is not a reading task',
    ]);
    expect(out.rejected).toHaveLength(3);
  });

  it('recognises tasks by their text when no sender filter is set', () => {
    const task = photo({ text: 'Day 3\nBook: Think Again\nPages 1 to 10' });
    const chat = photo({
      id: 500,
      from_id: 'user9',
      date_unixtime: String(DAY + 900),
      text: 'Good morning everyone!',
    });
    const out = extractTaskMessages([task, chat], {
      configuredRootIds: [],
      singleTopicKey: -1,
    });
    expect(out.tasks.map((t) => t.messageIds[0])).toEqual([task.id]);
    expect(out.tasks[0].score).toBeGreaterThanOrEqual(7);
    expect(out.rejected[0].messageIds).toEqual([500]);
  });

  it('uses one topic for a whole per-topic export', () => {
    const a = photo({ text: 'Day 3\nBook: Think Again\nPages 1 to 10' }); // no reply chain at all
    const out = extractTaskMessages([a], {
      allowedSenderIds: ['user1'],
      configuredRootIds: [],
      singleTopicKey: -1,
    });
    expect(out.tasks).toHaveLength(1);
    expect(out.tasks[0].topicRootId).toBe(-1);
  });

  it('keeps text-only task metadata and does not mark its image as missing', () => {
    const message = {
      id: 700,
      type: 'message',
      from_id: 'any-sender',
      date: '2026-11-26T07:00:00',
      date_unixtime: String(DAY),
      text: 'Day=1\nBook= Think Again\nPage number=08_28',
    } as RawMessage;
    const out = extractTaskMessages([message], {
      configuredRootIds: [],
      singleTopicKey: -1,
    });
    expect(out.tasks[0]).toMatchObject({
      messageIds: [700],
      postingDate: '2026-11-26T07:00:00',
      imagePaths: [],
      missingImages: 0,
    });
  });

  it('classifies attendance posts as unrelated and records the reason', () => {
    const message = {
      id: 701,
      type: 'message',
      from_id: 'any-sender',
      date_unixtime: String(DAY),
      text: 'Attendance 1\nThink Again\nDay 1\nPages 1-10',
    } as RawMessage;
    const out = extractTaskMessages([message], {
      configuredRootIds: [],
      singleTopicKey: -1,
    });
    expect(out.tasks).toHaveLength(0);
    expect(out.rejected[0]).toMatchObject({
      messageIds: [701],
      classification: 'not_a_task',
      reasons: ['attendance report, not a curriculum assignment'],
    });
    expect(out.skipped[0].reason).toContain('attendance');
  });

  it('groups photos posted seconds apart into one album task', () => {
    const a = photo({
      reply_to_message_id: 4,
      text: 'Day 4\nBook: Think Again\nPages 11 to 20',
    });
    const b = photo({
      reply_to_message_id: 4,
      date_unixtime: String(DAY + 1),
    });
    const later = photo({
      reply_to_message_id: 4,
      date_unixtime: String(DAY + 3600),
      text: 'Day 5\nBook: Think Again\nPages 21 to 30',
    });
    const out = extractTaskMessages([...topicMessages, a, b, later], opts);
    expect(out.tasks).toHaveLength(2);
    expect(out.tasks[0].messageIds).toEqual([a.id, b.id]);
    expect(out.tasks[0].caption).toBe(
      'Day 4\nBook: Think Again\nPages 11 to 20',
    );
    expect(out.tasks[0].imagePaths).toHaveLength(2);
  });

  it('flags images that the export did not download', () => {
    const m = photo({
      reply_to_message_id: 2,
      photo: '(File not included. Change data exporting settings to download.)',
      text: 'Day 3\nBook: Think Again\nPages 1 to 10',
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

  describe('Telegram text normalization and bilingual ranges', () => {
    it('normalizes decorative Unicode letters before task classification', () => {
      const caption =
        'good morning яєα∂єяѕ\n∂αу 12\nвσσк=The Psychology of Money\nραgє 10-30\nραgє 6-26';

      expect(cleanTelegramText(caption)).toContain('good morning readers');
      expect(classifyReadingTask(caption).category).toBe('reading_task');
      expect(parseBilingualPageRanges(caption)).toMatchObject({
        english: { startPage: 10, endPage: 30 },
        amharic: { startPage: 6, endPage: 26 },
        extras: 0,
      });
    });

    it('uses explicit language labels when the ranges are listed in reverse order', () => {
      expect(
        parseBilingualPageRanges('11-20 አማርኛ አንባቢዎች\n10-19 English readers'),
      ).toMatchObject({
        english: { startPage: 10, endPage: 19 },
        amharic: { startPage: 11, endPage: 20 },
      });
    });

    it('uses the highest explicit end page for repeated language ranges', () => {
      expect(
        parseBilingualPageRanges(
          'Pages 10-19 English readers\nPages 10-30 English readers\nPages 6-26 አማርኛ አንባቢዎች',
        ),
      ).toMatchObject({
        english: { startPage: 10, endPage: 30 },
        amharic: { startPage: 6, endPage: 26 },
        duplicateLanguage: true,
        extras: 1,
      });
    });

    it('normalizes a reversed range to ascending bounds and records a warning flag', () => {
      expect(parseBilingualPageRanges('Pages 30-21')).toMatchObject({
        english: { startPage: 21, endPage: 30 },
        reversedRanges: 1,
      });
    });

    it('ignores inspiration posts and task captions shorter than the import minimum', () => {
      expect(
        classifyReadingTask(
          "TODAY'S INSPIRATION TEXT\nThink Again, day 1, pages 1-10",
        ).category,
      ).toBe('not_a_task');

      const short = extractTaskMessages(
        [
          {
            id: 1,
            type: 'message',
            from_id: 'user1',
            date_unixtime: '1795676400',
            text: 'Day 1 pages 1-10',
          },
        ],
        {
          configuredRootIds: [],
          singleTopicKey: -1,
          minimumTaskLength: 30,
        },
      );
      expect(short.tasks).toHaveLength(0);
      expect(short.skipped[0].reason).toContain(
        'shorter than the task minimum',
      );
    });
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
      contentHtml: caption,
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

  it('does not skip a known book for long or above-page-count ranges', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Atomic Habits 1-10', 0),
        task(2, 'Think Again good morning', 1),
        task(2, 'Think Again 50-60', 2),
        task(2, 'Think Again 1-25', 3),
        task(2, 'Think Again 331-340', 4),
        task(2, 'Think Again 1-10', 4, { unixTime: DAY + 4 * 86400 + 60 }),
      ],
      config,
    );
    expect(
      plan.tasks.map((t) => t.issues.find((i) => i.level === 'error')?.code),
    ).toEqual([
      'BOOK_NOT_FOUND',
      'RANGE_MISSING',
      undefined,
      undefined,
      undefined,
      'DUPLICATE_DATE',
    ]);
    expect(plan.tasks.map((t) => t.status)).toEqual([
      'skip',
      'skip',
      'ok',
      'ok',
      'ok',
      'skip',
    ]);
    expect(plan.tasks[3].issues.map((issue) => issue.code)).toContain(
      'RANGE_TOO_LONG',
    );
    expect(plan.tasks[4].issues.map((issue) => issue.code)).toContain(
      'RANGE_PAST_BOOK_END',
    );
    expect(plan.tasks[4].endPage).toBe(340);
  });

  it('infers a missing range from the previous end and can opt into a first range', () => {
    const gap = buildImportPlan(
      [task(2, 'Think Again 1-10', 0), task(2, 'Think Again 21-30', 1)],
      config,
    );
    expect(gap.tasks[1].status).toBe('ok');
    expect(gap.tasks[1].issues[0].code).toBe('RANGE_NOT_CONTIGUOUS');
    expect(gap.tasks[1].issues[0].message).toContain(
      'intervening assignments may be missing',
    );

    const inferred = buildImportPlan(
      [task(2, 'Think Again 1-10', 0), task(2, 'Think Again day two', 1)],
      config,
    );
    expect(inferred.tasks[1]).toMatchObject({
      status: 'ok',
      startPage: 11,
      endPage: 20,
      rangeSource: 'inferred',
    });

    const firstRange = buildImportPlan(
      [task(2, 'Think Again day one', 0)],
      config,
      { allowInferredRanges: true },
    );
    expect(firstRange.tasks[0]).toMatchObject({
      status: 'ok',
      startPage: 1,
      endPage: 10,
      rangeSource: 'inferred',
    });
  });

  it('allows up to five extra pages and a one-page overlap', () => {
    const result = buildImportPlan(
      [task(-1, 'Think Again 231-251', 0), task(-1, 'Think Again 251-274', 1)],
      parseImportConfig({
        batch: 'B',
        topics: [
          { paceGroup: 'G', minPages: 20, maxPages: 20, exportDir: 'g' },
        ],
        books: [{ order: 1, title: 'Think Again', pageCount: 336 }],
      }),
    );
    expect(result.tasks[1].status).toBe('ok');
    expect(
      result.tasks[1].issues.some(
        (issue) => issue.code === 'RANGE_OVER_PACE_BY_UP_TO_5',
      ),
    ).toBe(true);
    expect(
      result.tasks[1].issues.some(
        (issue) => issue.code === 'RANGE_NOT_CONTIGUOUS',
      ),
    ).toBe(false);
  });

  it('uses explicit AI fields and accepts a long range when it continues the book', () => {
    const plan = buildImportPlan(
      [
        task(-1, 'The Art of Thinking Clearly day 1 pages 1-10', 0),
        task(-1, 'Day 38: page 221 to 225; ገፅ 286-305', 1, {
          aiParsed: {
            reason: 'English page range selected from a bilingual post.',
            bookTitle: 'The Art of Thinking Clearly',
            dayNumber: 38,
            startPage: 11,
            endPage: 40,
          },
        }),
      ],
      parseImportConfig({
        batch: 'B',
        topics: [
          { paceGroup: 'G', minPages: 20, maxPages: 20, exportDir: 'g' },
        ],
        books: [{ order: 1, title: 'The Art of Thinking Clearly' }],
      }),
    );

    expect(plan.tasks[1]).toMatchObject({
      status: 'ok',
      bookTitle: 'The Art of Thinking Clearly',
      sourceDayNumber: 38,
      startPage: 11,
      endPage: 40,
      parsedBy: 'ai',
      aiReason: 'English page range selected from a bilingual post.',
    });
    expect(plan.tasks[1].issues.map((issue) => issue.code)).toContain(
      'RANGE_OVER_PACE_SEQUENCE',
    );
  });

  it('fills an incomplete AI range from explicit caption bounds and keeps the higher end', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Dopamine Nation Day 1 pages 1-12', 0, {
          aiParsed: {
            reason: 'The caption gives the lower end; use the larger AI end.',
            bookTitle: 'Dopamine Nation',
            dayNumber: 1,
            startPage: 1,
            endPage: 15,
          },
        }),
      ],
      config,
    );

    expect(plan.tasks[0]).toMatchObject({
      status: 'ok',
      sourceDayNumber: 1,
      startPage: 1,
      endPage: 15,
    });
    expect(plan.tasks[0].issues.map((issue) => issue.code)).toContain(
      'RANGE_OVER_PACE_BY_UP_TO_5',
    );
  });

  it('uses the explicit English bounds when the AI only returns one endpoint', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Dopamine Nation Day 1 pages 1-12', 0, {
          aiParsed: {
            reason: 'English end page extracted from the caption.',
            bookTitle: 'Dopamine Nation',
            dayNumber: 1,
            startPage: null,
            endPage: 15,
          },
        }),
      ],
      config,
    );

    expect(plan.tasks[0]).toMatchObject({
      status: 'ok',
      startPage: 1,
      endPage: 15,
    });
  });

  it('uses a warned first-pace inference when AI confirms a known book but finds no range', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Think Again Day 1', 0, {
          aiParsed: {
            reason: 'The book and reading assignment are clear.',
            bookTitle: 'Think Again',
            dayNumber: 1,
            startPage: null,
            endPage: null,
          },
        }),
      ],
      config,
    );

    expect(plan.tasks[0]).toMatchObject({
      status: 'ok',
      startPage: 1,
      endPage: 10,
      rangeSource: 'inferred',
    });
    expect(plan.tasks[0].issues[0]).toMatchObject({
      level: 'warning',
      code: 'RANGE_INFERRED',
    });
  });

  it('keeps possible tasks out of the import-ready set', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Day 1\nThe Magic of Thinking Big\nPreface', 0, {
          classification: 'possible_reading_task',
        }),
      ],
      config,
    );
    expect(plan.tasks[0].status).toBe('skip');
    expect(plan.tasks[0].issues[0].code).toBe('POSSIBLE_READING_TASK');
  });

  it('takes a page count only from a finished book', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Dopamine Nation book 1-10', 0),
        task(2, 'Dopamine Nation book 11-17', 1),
        task(2, 'Think and Grow Rich 1-10', 2),
        task(2, 'Think and Grow Rich 11-20', 3),
      ],
      config,
    );
    expect(
      [...plan.pageCountHints.entries()].map(([k, v]) => [k, v.pageCount]),
    ).toEqual([['Dopamine Nation', 17]]);
  });

  it('keeps the formatted content alongside the plain caption', () => {
    const plan = buildImportPlan(
      [
        task(2, 'Think Again 1-10', 0, {
          contentHtml: '<b>Think Again</b> 1-10',
        }),
      ],
      config,
    );
    expect(plan.tasks[0].contentHtml).toBe('<b>Think Again</b> 1-10');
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
    expect(plan.tasks[0].status).toBe('ok');
    expect(plan.unmappedTopics.get(99)).toBe(1);
  });
});

describe('range-based pace groups', () => {
  const ranged = parseImportConfig({
    batch: 'B',
    allowedSenderIds: ['u'],
    topics: [
      { paceGroup: 'Rehletel', minPages: 10, maxPages: 15, exportDir: 'r' },
      { paceGroup: 'Hirastul', minPages: 20, maxPages: 30, exportDir: 'h' },
    ],
    books: [{ order: 1, title: 'Atomic Habits' }],
  });
  const t = (key: number, caption: string, day: number) => ({
    messageIds: [nextId++],
    topicRootId: key,
    senderId: 'u',
    unixTime: DAY + day * 86400,
    caption,
    contentHtml: caption,
    imagePaths: ['photos/a.jpg'],
    missingImages: 0,
  });

  it('accepts any max (15, 30), lets task sizes vary, warns below min, and tolerates up to five extra pages', () => {
    const plan = buildImportPlan(
      [
        t(-1, 'Atomic Habits 1-12', 0), // 12 pages: fine for 10-15
        t(-1, 'Atomic Habits 13-27', 1), // 15 pages: fine
        t(-1, 'Atomic Habits 28-33', 2), // 6 pages: below min -> warning
        t(-1, 'Atomic Habits 34-50', 3), // 17 pages: above max -> error
        t(-2, 'Atomic Habits 1-28', 0), // 28 pages: fine for 20-30
        t(-2, 'Atomic Habits 29-61', 1), // 33 pages: above max -> error
      ],
      ranged,
    );
    expect(
      plan.tasks.map((x) => [x.status, x.issues[0]?.code ?? null]),
    ).toEqual([
      ['ok', null],
      ['ok', null],
      ['ok', 'RANGE_TOO_SHORT'],
      ['ok', 'RANGE_OVER_PACE_BY_UP_TO_5'],
      ['ok', null],
      ['ok', 'RANGE_OVER_PACE_BY_UP_TO_5'],
    ]);
  });

  it('allows a short final range at the end of a book', () => {
    const cfg = parseImportConfig({
      ...{
        batch: 'B',
        allowedSenderIds: ['u'],
        topics: [
          { paceGroup: 'R', minPages: 10, maxPages: 15, exportDir: 'r' },
        ],
      },
      books: [{ order: 1, title: 'Atomic Habits', pageCount: 30 }],
    });
    const plan = buildImportPlan(
      [
        t(-1, 'Atomic Habits 1-12', 0),
        t(-1, 'Atomic Habits 13-24', 1),
        t(-1, 'Atomic Habits 25-30', 2),
      ],
      cfg,
    );
    expect(plan.tasks.map((x) => x.status)).toEqual(['ok', 'ok', 'ok']);
    expect(plan.tasks[2].issues).toEqual([]);
  });

  it('requires minPages and rejects min above max', () => {
    expect(() =>
      parseImportConfig({
        batch: 'B',
        allowedSenderIds: ['u'],
        topics: [
          { paceGroup: 'R', minPages: 20, maxPages: 15, exportDir: 'r' },
        ],
        books: [{ order: 1, title: 'A' }],
      }),
    ).toThrow(/minPages cannot exceed maxPages/);
  });
});

describe('classifyReadingTask', () => {
  it('accepts a full task post', () => {
    const r = classifyReadingTask(
      'Day 12\nBook: Think Again\nPage number = 21 to 30',
    );
    expect(r.isTask).toBe(true);
  });

  it('rejects ordinary chat and attendance reports, even with book/page clues', () => {
    expect(
      classifyReadingTask('Good morning everyone, well done!').isTask,
    ).toBe(false);
    expect(
      classifyReadingTask('Attendance 1\nThink Again\nDay 1\nPages 1-10')
        .category,
    ).toBe('not_a_task');
    expect(classifyReadingTask('').isTask).toBe(false);
  });

  it('can be made stricter or looser with the score', () => {
    const text = 'Pages 1 to 10';
    expect(classifyReadingTask(text, 7).isTask).toBe(false);
    expect(classifyReadingTask(text, 4).isTask).toBe(true);
  });
});

describe('caption parsing forms', () => {
  it('extracts only explicitly labeled authors', () => {
    expect(
      extractLabeledAuthor('Book= Think Again\nAuthor=Adam Grant\nDay=1'),
    ).toBe('Adam Grant');
    expect(extractLabeledAuthor('Think Again by Adam Grant')).toBeNull();
  });

  it.each([
    ['Day=1', 1],
    ['Day 1', 1],
    ['#4', 4],
    ['opening pages only', null],
  ])('parses only explicit day numbers from %s', (caption, expected) => {
    expect(parseTaskDayNumber(caption)).toBe(expected);
  });

  it('reads "page number = 21 to 30" and "pages 5_10"', () => {
    expect(parsePageRange('Page number = 21 to 30')).toEqual({
      startPage: 21,
      endPage: 30,
    });
    expect(parsePageRange('pages 5_10')).toEqual({ startPage: 5, endPage: 10 });
  });

  it('normalizes descending page ranges instead of skipping the task', () => {
    const invalid = buildImportPlan(
      [
        {
          messageIds: [nextId++],
          topicRootId: -1,
          senderId: 'u',
          unixTime: DAY,
          caption: 'Day 3\nThink Again\nPages 50-40',
          contentHtml: '',
          imagePaths: [],
          missingImages: 0,
          score: 7,
          reasons: [],
          classification: 'reading_task',
        },
      ],
      parseImportConfig({
        batch: 'B',
        topics: [
          { paceGroup: 'G', minPages: 20, maxPages: 20, exportDir: 'g' },
        ],
        books: [{ order: 1, title: 'Think Again' }],
      }),
    ).tasks[0];
    expect(invalid.status).toBe('ok');
    expect(invalid.startPage).toBe(40);
    expect(invalid.endPage).toBe(50);
    expect(
      invalid.issues.some(
        (issue) => issue.code === 'RANGE_REVERSED_NORMALIZED',
      ),
    ).toBe(true);
    expect(invalid.issues.some((issue) => issue.code === 'RANGE_MISSING')).toBe(
      false,
    );
  });

  it('prefers the labeled book line', () => {
    const m = matchBookInCaption(
      'Day 2\nBook: Think Again\nPages 1-10',
      config.books,
    );
    expect(m.kind).toBe('matched');
  });
});

describe('task bank only topics', () => {
  it('allows several tasks on one date and flags storeDailyTasks off', () => {
    const c = parseImportConfig({
      batch: 'B2',
      topics: [
        {
          rootId: 2,
          paceGroup: 'Ten',
          minPages: 1,
          maxPages: 10,
          storeDailyTasks: false,
        },
      ],
      books: [{ order: 1, title: 'Think Again' }],
    });
    expect(c.topics[0].storeDailyTasks).toBe(false);
    expect(c.allowedSenderIds).toEqual([]);
    const mk = (id: number, range: string) =>
      ({
        messageIds: [id],
        topicRootId: 2,
        senderId: 'u',
        unixTime: DAY,
        caption: `Day ${id}\nBook: Think Again\n${range}`,
        contentHtml: '',
        imagePaths: ['a.jpg'],
        missingImages: 0,
        score: 10,
        reasons: [],
      }) as never;
    const plan = buildImportPlan(
      [mk(1, 'Pages 1 to 10'), mk(2, 'Pages 11 to 20')],
      c,
      {
        imageExists: () => true,
      },
    );
    expect(
      plan.tasks.every(
        (t) => !t.issues.some((i) => i.code === 'DUPLICATE_DATE'),
      ),
    ).toBe(true);
    expect(plan.tasks.every((t) => t.storeDailyTasks === false)).toBe(true);
  });
});
