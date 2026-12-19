import type { ImportBookConfig } from './config';
import {
  cleanTelegramText,
  matchBookInCaption,
  normalizeForMatch,
} from './parse-caption';
import { flattenText, type RawMessage } from './parse-export';

export type HistoryReflectionCandidate = {
  batchName: string;
  paceGroup: string;
  topicKey: number;
  bookTitle: string;
  attendanceNumber: number;
  senderId: string;
  senderName: string | null;
  telegramChatId: string;
  telegramMessageId: number;
  postedAt: Date;
  content: string;
};

export type AttendanceEvidence = {
  batchName: string;
  paceGroup: string;
  topicKey: number;
  bookTitle: string;
  attendanceNumber: number;
  senderId: string;
  telegramMessageId: number;
  source: 'pace_admin' | 'member_reflection';
};

export type HistoryParseIssue = {
  batchName: string;
  paceGroup: string;
  topicKey: number;
  telegramMessageId: number;
  reason: string;
};

export type HistoryAiCandidate = {
  batchName: string;
  paceGroup: string;
  topicKey: number;
  telegramChatId: string;
  telegramMessageId: number;
  senderId: string;
  senderName: string | null;
  postedAt: Date;
  content: string;
  isConfirmedTaskPoster: boolean;
};

export type HistoryParseResult = {
  reflections: HistoryReflectionCandidate[];
  attendanceEvidence: AttendanceEvidence[];
  issues: HistoryParseIssue[];
  aiCandidates: HistoryAiCandidate[];
  counts: {
    messagesScanned: number;
    serviceMessages: number;
    inspirationQuotes: number;
    shortMessages: number;
    chatter: number;
  };
};

export type AttendanceGroupSummary = {
  batchName: string;
  paceGroup: string;
  bookTitle: string;
  expectedAttendance: number;
  memberShortfalls: Array<{
    member: string;
    submittedNumbers: number[];
    missingNumbers: string;
  }>;
};

export type AttendanceSummaryInput = {
  reflections: HistoryReflectionCandidate[];
  attendanceEvidence: AttendanceEvidence[];
};

export type ParseTopicHistoryOptions = {
  batchName: string;
  paceGroup: string;
  topicKey: number;
  telegramChatId: string | null;
  messages: RawMessage[];
  books: ImportBookConfig[];
  confirmedTaskPosterIds: Set<string>;
  excludedMessageIds?: Set<number>;
};

export function parseTelegramUserId(senderId: string): bigint | null {
  const match = /^user(\d+)$/iu.exec(senderId);
  if (!match) return null;
  const userId = BigInt(match[1]);
  return userId > BigInt(0) ? userId : null;
}

function attendanceKey(
  batchName: string,
  paceGroup: string,
  bookTitle: string,
): string {
  return `${batchName}\u0000${paceGroup}\u0000${normalizeForMatch(bookTitle)}`;
}

function missingNumberRanges(expected: number, submitted: Set<number>): string {
  const missing: number[] = [];
  for (let number = 1; number <= expected; number += 1) {
    if (!submitted.has(number)) missing.push(number);
  }
  if (missing.length === 0) return 'none';

  const ranges: string[] = [];
  let start = missing[0];
  let previous = start;
  for (const number of missing.slice(1)) {
    if (number === previous + 1) {
      previous = number;
      continue;
    }
    ranges.push(start === previous ? `${start}` : `${start}-${previous}`);
    start = number;
    previous = number;
  }
  ranges.push(start === previous ? `${start}` : `${start}-${previous}`);
  return ranges.join(', ');
}

export function summarizeAttendance(
  batchesInput: AttendanceSummaryInput[],
): AttendanceGroupSummary[] {
  const evidenceByGroup = new Map<string, AttendanceEvidence[]>();
  const reflectionsByGroup = new Map<string, HistoryReflectionCandidate[]>();

  for (const input of batchesInput) {
    for (const evidence of input.attendanceEvidence) {
      const key = attendanceKey(
        evidence.batchName,
        evidence.paceGroup,
        evidence.bookTitle,
      );
      const group = evidenceByGroup.get(key) ?? [];
      group.push(evidence);
      evidenceByGroup.set(key, group);
    }
    for (const reflection of input.reflections) {
      const key = attendanceKey(
        reflection.batchName,
        reflection.paceGroup,
        reflection.bookTitle,
      );
      const group = reflectionsByGroup.get(key) ?? [];
      group.push(reflection);
      reflectionsByGroup.set(key, group);
    }
  }

  return [...evidenceByGroup.entries()]
    .map(([key, evidence]) => {
      const [batchName, paceGroup] = key.split('\u0000');
      const reflectionGroup = reflectionsByGroup.get(key) ?? [];
      const expectedAttendance = Math.max(
        ...evidence.map((entry) => entry.attendanceNumber),
      );
      const byMember = new Map<
        string,
        { name: string; numbers: Set<number> }
      >();

      for (const reflection of reflectionGroup) {
        const member = byMember.get(reflection.senderId) ?? {
          name: reflection.senderName ?? reflection.senderId,
          numbers: new Set<number>(),
        };
        member.numbers.add(reflection.attendanceNumber);
        byMember.set(reflection.senderId, member);
      }

      return {
        batchName,
        paceGroup,
        bookTitle: evidence[0].bookTitle,
        expectedAttendance,
        memberShortfalls: [...byMember.values()]
          .map(({ name, numbers }) => ({
            member: name,
            submittedNumbers: [...numbers].sort((a, b) => a - b),
            missingNumbers: missingNumberRanges(expectedAttendance, numbers),
          }))
          .filter((member) => member.missingNumbers !== 'none'),
      };
    })
    .sort(
      (a, b) =>
        a.batchName.localeCompare(b.batchName) ||
        a.paceGroup.localeCompare(b.paceGroup) ||
        a.bookTitle.localeCompare(b.bookTitle),
    );
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readUnixTime(message: RawMessage): number | null {
  const value = message.date_unixtime;
  const unixTime =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value)
        ? Number(value)
        : NaN;
  return Number.isSafeInteger(unixTime) && unixTime > 0 ? unixTime : null;
}

export function parseAttendanceNumber(text: string): number | null {
  const normalized = cleanTelegramText(text);
  const match =
    /\battendance\s*(?:(?:number|no\.?)\s*)?(?:[#:=.-]\s*)?(\d{1,4})\b|\battended\s*(?:task|day|number|#)?\s*(?:[:=#.-]\s*)?(\d{1,4})\b|(\d{1,4})\s*(?:st|nd|rd|th)?\s+attendance\b/iu.exec(
      normalized,
    );
  const value = match?.slice(1).find((part) => part !== undefined);
  if (!value) return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

export function parseTopicHistory(
  options: ParseTopicHistoryOptions,
): HistoryParseResult {
  const result: HistoryParseResult = {
    reflections: [],
    attendanceEvidence: [],
    issues: [],
    aiCandidates: [],
    counts: {
      messagesScanned: options.messages.length,
      serviceMessages: 0,
      inspirationQuotes: 0,
      shortMessages: 0,
      chatter: 0,
    },
  };

  for (const message of options.messages) {
    if (options.excludedMessageIds?.has(message.id)) continue;
    if (message.type === 'service') {
      result.counts.serviceMessages += 1;
      continue;
    }
    if (message.type !== 'message') {
      result.counts.chatter += 1;
      continue;
    }

    const content = flattenText(message);
    const normalized = cleanTelegramText(content);
    if (/\btoday'?s inspiration text\b/u.test(normalized)) {
      result.counts.inspirationQuotes += 1;
      continue;
    }
    if (content.trim().length < 30) {
      result.counts.shortMessages += 1;
      continue;
    }

    const attendanceNumber = parseAttendanceNumber(content);
    const match = matchBookInCaption(content, options.books);
    const senderId = readString(message.from_id) ?? '';
    const postedAtUnix = readUnixTime(message);
    const isConfirmedTaskPoster =
      options.confirmedTaskPosterIds.has(senderId);
    const hasHistoryCue =
      /\b(attendance|attended|reflection)\b|አቴንዳንስ/iu.test(normalized) ||
      match.kind === 'matched';
    const needsAiReview =
      (attendanceNumber === null || match.kind !== 'matched') && hasHistoryCue;
    let queuedForAi = false;

    if (needsAiReview) {
      if (!senderId || postedAtUnix === null || !options.telegramChatId) {
        result.issues.push({
          batchName: options.batchName,
          paceGroup: options.paceGroup,
          topicKey: options.topicKey,
          telegramMessageId: message.id,
          reason:
            'Potential reflection or attendance post is missing a stable sender id, timestamp, or chat id for AI-assisted review.',
        });
      } else if (!Number.isSafeInteger(message.id) || message.id <= 0) {
        result.issues.push({
          batchName: options.batchName,
          paceGroup: options.paceGroup,
          topicKey: options.topicKey,
          telegramMessageId: message.id,
          reason: 'Telegram message id is not a positive safe integer.',
        });
      } else {
        result.aiCandidates.push({
          batchName: options.batchName,
          paceGroup: options.paceGroup,
          topicKey: options.topicKey,
          telegramChatId: options.telegramChatId,
          telegramMessageId: message.id,
          senderId,
          senderName:
            readString(message.from) ?? readString(message.from_name) ?? null,
          postedAt: new Date(postedAtUnix * 1000),
          content,
          isConfirmedTaskPoster,
        });
        queuedForAi = true;
      }
    }

    if (attendanceNumber === null) {
      result.counts.chatter += 1;
      continue;
    }

    if (match.kind !== 'matched') {
      if (queuedForAi) continue;
      result.issues.push({
        batchName: options.batchName,
        paceGroup: options.paceGroup,
        topicKey: options.topicKey,
        telegramMessageId: message.id,
        reason:
          match.kind === 'ambiguous'
            ? `Attendance number ${attendanceNumber} matches multiple configured books.`
            : `Attendance number ${attendanceNumber} has no configured book match.`,
      });
      continue;
    }

    if (!senderId || postedAtUnix === null) {
      result.issues.push({
        batchName: options.batchName,
        paceGroup: options.paceGroup,
        topicKey: options.topicKey,
        telegramMessageId: message.id,
        reason: 'Missing a stable sender id or valid Telegram timestamp.',
      });
      continue;
    }

    const source = isConfirmedTaskPoster ? 'pace_admin' : 'member_reflection';
    result.attendanceEvidence.push({
      batchName: options.batchName,
      paceGroup: options.paceGroup,
      topicKey: options.topicKey,
      bookTitle: match.book.title,
      attendanceNumber,
      senderId,
      telegramMessageId: message.id,
      source,
    });

    if (source === 'pace_admin') continue;
    if (!options.telegramChatId) {
      result.issues.push({
        batchName: options.batchName,
        paceGroup: options.paceGroup,
        topicKey: options.topicKey,
        telegramMessageId: message.id,
        reason: 'Export does not contain a stable Telegram chat id.',
      });
      continue;
    }
    if (!Number.isSafeInteger(message.id) || message.id <= 0) {
      result.issues.push({
        batchName: options.batchName,
        paceGroup: options.paceGroup,
        topicKey: options.topicKey,
        telegramMessageId: message.id,
        reason: 'Telegram message id is not a positive safe integer.',
      });
      continue;
    }

    result.reflections.push({
      batchName: options.batchName,
      paceGroup: options.paceGroup,
      topicKey: options.topicKey,
      bookTitle: match.book.title,
      attendanceNumber,
      senderId,
      senderName:
        readString(message.from) ?? readString(message.from_name) ?? null,
      telegramChatId: options.telegramChatId,
      telegramMessageId: message.id,
      postedAt: new Date(postedAtUnix * 1000),
      content,
    });
  }

  return result;
}
