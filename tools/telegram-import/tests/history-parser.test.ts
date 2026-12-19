import { describe, expect, it } from 'vitest';

import { parseImportConfig } from '../config';
import {
  parseAttendanceNumber,
  parseTelegramUserId,
  parseTopicHistory,
  summarizeAttendance,
} from '../history-parser';
import type { RawMessage } from '../parse-export';

const config = parseImportConfig({
  batch: 'Batch 2',
  topics: [
    { paceGroup: '20-30 Pages', minPages: 20, maxPages: 30, exportDir: '2030' },
  ],
  books: [{ order: 1, title: 'The Psychology of Money' }],
});

function message(id: number, text: string, senderId = 'user123'): RawMessage {
  return {
    id,
    type: 'message',
    from_id: senderId,
    from: 'Reader Display Name',
    date_unixtime: '1795676400',
    text,
  };
}

describe('Telegram reflection history parsing', () => {
  it('summarizes observed attendance without importing database code', () => {
    const result = parseTopicHistory({
      batchName: config.batch,
      paceGroup: config.topics[0].paceGroup,
      topicKey: -1,
      telegramChatId: '-100123',
      messages: [
        message(
          1,
          'Attendance 5\nThe Psychology of Money attendance report for the group is complete.',
          'user999',
        ),
        message(
          2,
          'Attendance 2\nThe Psychology of Money taught me to plan carefully and reflect on long-term choices.',
        ),
      ],
      books: config.books,
      confirmedTaskPosterIds: new Set(['user999']),
    });

    expect(
      summarizeAttendance([
        {
          reflections: result.reflections,
          attendanceEvidence: result.attendanceEvidence,
        },
      ]),
    ).toEqual([
      {
        batchName: 'Batch 2',
        paceGroup: '20-30 Pages',
        bookTitle: 'The Psychology of Money',
        expectedAttendance: 5,
        memberShortfalls: [
          {
            member: 'Reader Display Name',
            submittedNumbers: [2],
            missingNumbers: '1, 3-5',
          },
        ],
      },
    ]);
  });

  it('extracts only explicit attendance numbers', () => {
    expect(parseAttendanceNumber('Attendance #12')).toBe(12);
    expect(parseAttendanceNumber('I read day 12 and pages 10-20')).toBeNull();
  });

  it('queues uncertain book reflections for AI and excludes known task posts', () => {
    const result = parseTopicHistory({
      batchName: config.batch,
      paceGroup: config.topics[0].paceGroup,
      topicKey: -1,
      telegramChatId: '-100123',
      messages: [
        message(
          10,
          'The Psychology of Money taught me to plan carefully and reflect on long-term choices.',
        ),
        message(
          11,
          'The Psychology of Money is the reading for Day 4, pages 20-30.',
        ),
      ],
      books: config.books,
      confirmedTaskPosterIds: new Set(),
      excludedMessageIds: new Set([11]),
    });

    expect(result.aiCandidates).toHaveLength(1);
    expect(result.aiCandidates[0]).toMatchObject({
      telegramMessageId: 10,
      isConfirmedTaskPoster: false,
      content:
        'The Psychology of Money taught me to plan carefully and reflect on long-term choices.',
    });
  });

  it('separates public reflections from confirmed admin attendance evidence', () => {
    const result = parseTopicHistory({
      batchName: config.batch,
      paceGroup: config.topics[0].paceGroup,
      topicKey: -1,
      telegramChatId: '-100123',
      messages: [
        {
          id: 1,
          type: 'service',
          action: 'topic_created',
        },
        message(
          2,
          "TODAY'S INSPIRATION TEXT\nThink Again, Day 1, pages 1-10, remember to read.",
        ),
        message(
          3,
          'Attendance 2\nThe Psychology of Money taught me to plan carefully and reflect on long-term choices.',
        ),
        message(
          4,
          'Attendance 5\nThe Psychology of Money attendance report for the group is complete.',
          'user999',
        ),
      ],
      books: config.books,
      confirmedTaskPosterIds: new Set(['user999']),
    });

    expect(result.reflections).toHaveLength(1);
    expect(result.reflections[0]).toMatchObject({
      bookTitle: 'The Psychology of Money',
      attendanceNumber: 2,
      senderId: 'user123',
      senderName: 'Reader Display Name',
      telegramChatId: '-100123',
      telegramMessageId: 3,
    });
    expect(result.attendanceEvidence).toEqual([
      expect.objectContaining({
        attendanceNumber: 2,
        source: 'member_reflection',
      }),
      expect.objectContaining({
        attendanceNumber: 5,
        source: 'pace_admin',
      }),
    ]);
    expect(result.counts).toMatchObject({
      messagesScanned: 4,
      serviceMessages: 1,
      inspirationQuotes: 1,
    });
  });

  it('requires numeric Telegram user ids for profile linking', () => {
    expect(parseTelegramUserId('user123')).toBe(123n);
    expect(parseTelegramUserId('channel123')).toBeNull();
  });
});
