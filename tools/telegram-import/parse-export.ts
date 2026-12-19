/**
 * Reads a Telegram Desktop "Export chat history" result.json and turns the
 * message posts into task candidates, grouped by forum topic.
 * Pure functions only: no filesystem, no database.
 */

import { classifyReadingTask, DEFAULT_TASK_SCORE } from './classify-task';

export type RawMessage = { id: number; type: string; [key: string]: unknown };

export type AiTaskParse = {
  reason: string;
  bookTitle: string | null;
  dayNumber: number | null;
  startPage: number | null;
  endPage: number | null;
};

export type ExportTask = {
  /** All message ids that make up the task (an album has several). */
  messageIds: number[];
  topicRootId: number;
  senderId: string;
  /** Unix seconds of the first message. */
  unixTime: number;
  /** Original Telegram export timestamp, when provided. */
  postingDate?: string;
  /** Plain text of the post; used to find the book and the page range. */
  caption: string;
  /** The same text with its formatting, as Telegram HTML. Stored as content. */
  contentHtml: string;
  /** Paths relative to the export folder. */
  imagePaths: string[];
  /** Image messages whose file was not downloaded by the export. */
  missingImages: number;
  /** Task classifier result for the caption. */
  score: number;
  reasons: string[];
  classification?: 'reading_task' | 'possible_reading_task';
  aiParsed?: AiTaskParse;
};

/** A message that did not look like a reading task. */
export type RejectedPost = {
  messageIds: number[];
  topicRootId: number;
  senderId: string;
  unixTime: number;
  postingDate?: string;
  caption: string;
  contentHtml: string;
  imagePaths: string[];
  score: number;
  reasons: string[];
  snippet: string;
  classification: 'possible_reading_task' | 'not_a_task';
};

export type SkippedMessage = { messageId: number; reason: string };

export type ExtractResult = {
  tasks: ExportTask[];
  skipped: SkippedMessage[];
  /** Messages left out because their text is not a reading task. */
  rejected: RejectedPost[];
  topicTitles: Map<number, string>;
};

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return null;
}

/**
 * Rebuilds a message's text. Telegram stores `text` either as a string or as
 * an array of strings and objects, so `text_entities` is preferred.
 */
export function flattenText(message: Record<string, unknown>): string {
  const entities = message.text_entities;
  if (Array.isArray(entities)) {
    const joined = entities
      .map((e) =>
        e && typeof e === 'object'
          ? (str((e as { text?: unknown }).text) ?? '')
          : '',
      )
      .join('')
      .trim();
    if (joined) return joined;
  }
  const text = message.text;
  if (typeof text === 'string') return text.trim();
  if (Array.isArray(text)) {
    return text
      .map((part) =>
        typeof part === 'string'
          ? part
          : part && typeof part === 'object'
            ? (str((part as { text?: unknown }).text) ?? '')
            : '',
      )
      .join('')
      .trim();
  }
  return '';
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const SIMPLE_TAGS: Record<string, string> = {
  bold: 'b',
  italic: 'i',
  underline: 'u',
  strikethrough: 's',
  code: 'code',
  pre: 'pre',
  blockquote: 'blockquote',
  spoiler: 'tg-spoiler',
};

/**
 * Rebuilds a message's text with its formatting as Telegram's HTML subset, so
 * the bot can post it back unchanged and an editor can show it. Entity types
 * with no HTML form (mentions, hashtags, commands, ...) stay plain text.
 */
export function messageToHtml(message: Record<string, unknown>): string {
  const entities = message.text_entities;
  if (Array.isArray(entities) && entities.length > 0) {
    const html = entities
      .map((raw) => {
        if (!raw || typeof raw !== 'object') return '';
        const e = raw as { type?: unknown; text?: unknown; href?: unknown };
        const text = escapeHtml(str(e.text) ?? '');
        const type = str(e.type) ?? 'plain';
        if (type === 'text_link' && str(e.href)) {
          const href = escapeHtml(str(e.href)!).replace(/"/g, '&quot;');
          return `<a href="${href}">${text}</a>`;
        }
        const tag = SIMPLE_TAGS[type];
        return tag ? `<${tag}>${text}</${tag}>` : text;
      })
      .join('')
      .trim();
    if (html) return html;
  }
  return escapeHtml(flattenText(message));
}

/**
 * Accepts a single-chat export (`{ messages: [...] }`) or a full export
 * (`{ chats: { list: [...] } }`, pick one with `chatName`).
 */
export function loadChatMessages(
  json: unknown,
  chatName?: string,
): {
  chatName: string;
  chatTitle: string | null;
  chatId: string | null;
  chatType: string | null;
  messages: RawMessage[];
} {
  if (!json || typeof json !== 'object') {
    throw new Error('Export is not a JSON object.');
  }
  const root = json as Record<string, unknown>;

  let chat: Record<string, unknown> | undefined;
  if (Array.isArray(root.messages)) {
    chat = root;
  } else {
    const list = (root.chats as { list?: unknown } | undefined)?.list;
    if (Array.isArray(list)) {
      const chats = list as Record<string, unknown>[];
      if (chatName) {
        chat = chats.find((c) => str(c.name) === chatName);
        if (!chat) throw new Error(`Chat "${chatName}" not found in export.`);
      } else if (chats.length === 1) {
        chat = chats[0];
      } else {
        const names = chats.map((c) => str(c.name) ?? '(unnamed)').join(', ');
        throw new Error(
          `Export holds several chats; pass --chat "<name>". Found: ${names}`,
        );
      }
    }
  }

  if (!chat || !Array.isArray(chat.messages)) {
    throw new Error('No messages found in export.');
  }

  const messages = (chat.messages as unknown[]).filter(
    (m): m is RawMessage =>
      !!m &&
      typeof m === 'object' &&
      typeof (m as { id?: unknown }).id === 'number' &&
      typeof (m as { type?: unknown }).type === 'string',
  );

  const rawChatId = chat.id;
  const chatId =
    (typeof rawChatId === 'string' && /^-?\d+$/.test(rawChatId)) ||
    (typeof rawChatId === 'number' && Number.isSafeInteger(rawChatId))
      ? String(rawChatId)
      : null;

  return {
    chatName: str(chat.name) ?? '(unnamed chat)',
    chatTitle: str(chat.name),
    chatId,
    chatType: str(chat.type),
    messages,
  };
}

/** Topic roots announced by `topic_created` service messages. */
export function findTopicTitles(messages: RawMessage[]): Map<number, string> {
  const titles = new Map<number, string>();
  for (const m of messages) {
    if (m.type === 'service' && m.action === 'topic_created') {
      titles.set(m.id, str(m.title) ?? '');
    }
  }
  return titles;
}

/**
 * Finds the topic a message belongs to by following `reply_to_message_id`
 * upward until a known topic root is reached. Returns null for the General
 * topic or when the chain never reaches a root.
 */
export function resolveTopicRoot(
  message: RawMessage,
  byId: Map<number, RawMessage>,
  roots: Set<number>,
): number | null {
  const seen = new Set<number>();
  let current: RawMessage | undefined = message;
  while (current) {
    const reply = num(current.reply_to_message_id);
    if (reply === null) return null;
    if (roots.has(reply)) return reply;
    if (seen.has(reply)) return null;
    seen.add(reply);
    current = byId.get(reply);
  }
  return null;
}

type Candidate = {
  id: number;
  unix: number;
  postingDate?: string;
  senderId: string;
  topicRootId: number;
  caption: string;
  contentHtml: string;
  imagePath: string | null;
  missingImage: boolean;
  mediaGroupId: string | null;
};

const ALBUM_WINDOW_SECONDS = 2;

export function extractTaskMessages(
  messages: RawMessage[],
  options: {
    /** Deprecated compatibility option. Messages are never filtered by sender. */
    allowedSenderIds?: string[];
    /** Score the classifier must reach (default 7). */
    minTaskScore?: number;
    /** Minimum caption length used by the production import CLI. */
    minimumTaskLength?: number;
    configuredRootIds: number[];
    /**
     * Set when the file is one topic's own export: every image post belongs to
     * this topic key, and no topic lookup is needed.
     */
    singleTopicKey?: number;
  },
): ExtractResult {
  const minScore = options.minTaskScore ?? DEFAULT_TASK_SCORE;
  const minimumTaskLength = options.minimumTaskLength ?? 0;
  const topicTitles = findTopicTitles(messages);
  const roots = new Set<number>([
    ...topicTitles.keys(),
    ...options.configuredRootIds,
  ]);
  const byId = new Map(messages.map((m) => [m.id, m]));
  const skipped: SkippedMessage[] = [];
  const candidates: Candidate[] = [];

  for (const m of [...messages].sort((a, b) => a.id - b.id)) {
    if (m.type !== 'message') continue;

    const photo = str(m.photo);
    const file = str(m.file);

    const senderId = str(m.from_id) ?? '';
    const topicRootId =
      options.singleTopicKey ?? resolveTopicRoot(m, byId, roots);
    if (topicRootId === null) {
      skipped.push({ messageId: m.id, reason: 'not inside a known topic' });
      continue;
    }

    const rawPath = photo ?? file ?? '';
    // Desktop writes "(File not included. ...)" when media was not downloaded.
    const imagePath = rawPath && !rawPath.startsWith('(') ? rawPath : null;

    candidates.push({
      id: m.id,
      unix: num(m.date_unixtime) ?? 0,
      postingDate: str(m.date) ?? undefined,
      senderId,
      topicRootId,
      caption: flattenText(m),
      contentHtml: messageToHtml(m),
      imagePath,
      missingImage: !!(photo || file) && imagePath === null,
      mediaGroupId: str(m.media_group_id) ?? null,
    });
  }

  // Albums: consecutive photos from one sender in one topic, seconds apart.
  const tasks: ExportTask[] = [];
  let last: Candidate | null = null;
  for (const c of candidates) {
    const sameAlbum =
      last !== null &&
      tasks.length > 0 &&
      c.imagePath !== null &&
      last.imagePath !== null &&
      last.senderId === c.senderId &&
      last.topicRootId === c.topicRootId &&
      ((last.mediaGroupId !== null && last.mediaGroupId === c.mediaGroupId) ||
        c.unix - last.unix <= ALBUM_WINDOW_SECONDS);

    if (sameAlbum) {
      const task = tasks[tasks.length - 1];
      task.messageIds.push(c.id);
      if (!task.caption && c.caption) {
        task.caption = c.caption;
        task.contentHtml = c.contentHtml;
      }
      if (c.imagePath) task.imagePaths.push(c.imagePath);
      else task.missingImages += 1;
    } else {
      tasks.push({
        messageIds: [c.id],
        topicRootId: c.topicRootId,
        senderId: c.senderId,
        unixTime: c.unix,
        postingDate: c.postingDate,
        caption: c.caption,
        contentHtml: c.contentHtml,
        imagePaths: c.imagePath ? [c.imagePath] : [],
        missingImages: c.missingImage ? 1 : 0,
        score: 0,
        reasons: [],
        classification: 'possible_reading_task',
      });
    }
    last = c;
  }

  // Keep only posts whose text reads like a reading task.
  const accepted: ExportTask[] = [];
  const rejected: RejectedPost[] = [];
  for (const task of tasks) {
    if (task.caption.trim().length < minimumTaskLength) {
      for (const id of task.messageIds) {
        skipped.push({
          messageId: id,
          reason: 'message is shorter than the task minimum length',
        });
      }
      continue;
    }
    const result = classifyReadingTask(task.caption, minScore);
    task.score = result.score;
    task.reasons = result.reasons;
    if (result.category === 'reading_task') {
      task.classification = 'reading_task';
      accepted.push(task);
      continue;
    }
    if (result.category === 'possible_reading_task') {
      task.classification = 'possible_reading_task';
      accepted.push(task);
      continue;
    }
    const reason = result.reasons.includes(
      'attendance report, not a curriculum assignment',
    )
      ? 'attendance report, not a curriculum assignment'
      : result.reasons.includes(
            'inspiration quote, not a curriculum assignment',
          )
        ? 'inspiration quote'
        : 'text is not a reading task';
    for (const id of task.messageIds) {
      skipped.push({ messageId: id, reason });
    }
    rejected.push({
      messageIds: task.messageIds,
      topicRootId: task.topicRootId,
      senderId: task.senderId,
      unixTime: task.unixTime,
      postingDate: task.postingDate,
      caption: task.caption,
      contentHtml: task.contentHtml,
      imagePaths: task.imagePaths,
      score: result.score,
      reasons: result.reasons,
      snippet: task.caption.replace(/\s+/g, ' ').slice(0, 80),
      classification: 'not_a_task',
    });
  }

  return { tasks: accepted, skipped, rejected, topicTitles };
}
