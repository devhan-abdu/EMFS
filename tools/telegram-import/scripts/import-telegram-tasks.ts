/**
 * Imports Batch 1 tasks from a Telegram Desktop export into the database.
 *
 *   pnpm import:tasks <export-folder> --config <config.json> [flags]
 *
 * Default is a dry run: it parses, plans and reads the database, but writes
 * nothing. Add --apply to create books, steps and pace groups. The batch must
 * already exist; --parse-only writes the JSON report without database access.
 *
 * Flags
 *   --config <file>          required, see the example config
 *   --chat <name>            pick one chat when a combined export holds several
 *   --apply                  write to the database and upload images
 *   --parse-only             parse and plan only; no database needed
 *   --no-ai                  skip the Gemini fallback
 *   --allow-inferred-ranges  fill a missing page range from the previous task
 *   --report <file>          also write the full plan as JSON
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  parseImportConfig,
  topicKey,
  type ImportConfig,
} from '@/tools/telegram-import/config';
import {
  extractTaskMessages,
  loadChatMessages,
  type ExportTask,
  type RejectedPost,
  type SkippedMessage,
} from '@/tools/telegram-import/parse-export';
import {
  buildImportPlan,
  type PlannedTask,
  type PlanOptions,
} from '@/tools/telegram-import/plan';
import {
  extractLabeledAuthor,
  matchBookInCaption,
} from '@/tools/telegram-import/parse-caption';
import { parseMessagesWithGemini } from '@/tools/telegram-import/gemini-fallback';

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

type TelegramSourceMetadata = {
  exportChatId: string | null;
  chatTitle: string | null;
  chatType: string | null;
  messageThreadId: number | null;
  topicName: string | null;
  topicIdCandidates: Array<{ messageThreadId: number; name: string }>;
};

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      config: { type: 'string' },
      chat: { type: 'string' },
      apply: { type: 'boolean', default: false },
      'parse-only': { type: 'boolean', default: false },
      'no-ai': { type: 'boolean', default: false },
      'allow-inferred-ranges': { type: 'boolean', default: false },
      report: { type: 'string' },
    },
  });

  const target = positionals[0];
  if (!target || !values.config) {
    fail(
      'Usage: pnpm import:tasks <export-folder> --config <config.json> [--apply] [--parse-only] [--no-ai]',
    );
  }
  if (!existsSync(target) || !statSync(target).isDirectory()) {
    fail(`Export folder not found: ${target}`);
  }
  const exportRoot = path.resolve(target);

  const config = parseImportConfig(
    JSON.parse(readFileSync(values.config, 'utf8')),
  );

  function readExport(dir: string) {
    const file = path.join(dir, 'result.json');
    if (!existsSync(file)) fail(`result.json not found in ${dir}`);
    return loadChatMessages(
      JSON.parse(readFileSync(file, 'utf8')),
      values.chat,
    );
  }

  // Each topic is read either from its own export folder (exportDir) or from one
  // combined group export in the root folder (rootId).
  const tasks: ExportTask[] = [];
  const skipped: SkippedMessage[] = [];
  const rejected: RejectedPost[] = [];
  const topicTitles = new Map<number, string>();
  const telegramSources = new Map<number, TelegramSourceMetadata>();
  const sources: string[] = [];

  config.topics.forEach((topic, index) => {
    if (!topic.exportDir) return;
    const dir = path.join(exportRoot, topic.exportDir);
    const chat = readExport(dir);
    const { messages } = chat;
    sources.push(`${topic.exportDir}: ${messages.length} messages`);
    const out = extractTaskMessages(messages, {
      minTaskScore: config.minTaskScore,
      minimumTaskLength: 30,
      configuredRootIds: [],
      singleTopicKey: topicKey(topic, index),
    });
    const topicIdCandidates = [...out.topicTitles.entries()]
      .sort(([a], [b]) => a - b)
      .map(([messageThreadId, name]) => ({ messageThreadId, name }));
    const messageThreadId =
      topic.rootId ??
      (topicIdCandidates.length === 1
        ? topicIdCandidates[0].messageThreadId
        : null);
    telegramSources.set(topicKey(topic, index), {
      exportChatId: chat.chatId,
      chatTitle: chat.chatTitle,
      chatType: chat.chatType,
      messageThreadId,
      topicName:
        messageThreadId === null
          ? null
          : (out.topicTitles.get(messageThreadId) ?? null),
      topicIdCandidates,
    });
    // Make image paths relative to the root folder so they resolve the same way.
    for (const t of out.tasks) {
      t.imagePaths = t.imagePaths.map((p) => path.join(topic.exportDir!, p));
      tasks.push(t);
    }
    skipped.push(...out.skipped);
    rejected.push(...out.rejected);
  });

  const combinedTopics = config.topics.filter((t) => !t.exportDir);
  if (combinedTopics.length > 0) {
    const chat = readExport(exportRoot);
    const { chatName, messages } = chat;
    sources.push(`${chatName}: ${messages.length} messages (combined export)`);
    const out = extractTaskMessages(messages, {
      minTaskScore: config.minTaskScore,
      minimumTaskLength: 30,
      configuredRootIds: combinedTopics.map((t) => t.rootId!),
    });
    tasks.push(...out.tasks);
    skipped.push(...out.skipped);
    rejected.push(...out.rejected);
    for (const [id, title] of out.topicTitles) topicTitles.set(id, title);
    for (const topic of combinedTopics) {
      const index = config.topics.indexOf(topic);
      telegramSources.set(topicKey(topic, index), {
        exportChatId: chat.chatId,
        chatTitle: chat.chatTitle,
        chatType: chat.chatType,
        messageThreadId: topic.rootId!,
        topicName: out.topicTitles.get(topic.rootId!) ?? null,
        topicIdCandidates: [...out.topicTitles.entries()]
          .sort(([a], [b]) => a - b)
          .map(([messageThreadId, name]) => ({ messageThreadId, name })),
      });
    }
  }

  const planOptions = {
    allowInferredRanges: values['allow-inferred-ranges'],
    imageExists: (rel) => existsSync(path.resolve(exportRoot, rel)),
  } satisfies PlanOptions;
  let plan = buildImportPlan(tasks, config, planOptions);

  type FallbackSource = {
    kind: 'task';
    task: ExportTask;
    topicRootId: number;
  };
  const fallbackInputs: Array<{
    id: number;
    paceGroup: string;
    text: string;
    date: string;
    sender: string;
  }> = [];
  const fallbackSources = new Map<string, FallbackSource>();
  const sourceKey = (paceGroup: string, id: number) => `${paceGroup}:${id}`;
  const addFallback = (
    source: FallbackSource,
    text: string,
    messageIds: number[],
    unixTime: number,
    postingDate: string | undefined,
  ) => {
    const topic = config.topics.find(
      (candidate, index) => topicKey(candidate, index) === source.topicRootId,
    );
    if (!topic || messageIds.length === 0) return;
    const id = messageIds[0];
    const key = sourceKey(topic.paceGroup, id);
    if (fallbackSources.has(key)) {
      throw new Error(
        `More than one fallback candidate has message id ${id} in ${topic.paceGroup}.`,
      );
    }
    fallbackSources.set(key, source);
    fallbackInputs.push({
      id,
      paceGroup: topic.paceGroup,
      text,
      date: postingDate ?? new Date(unixTime * 1000).toISOString(),
      sender: 'redacted',
    });
  };

  const taskByKey = new Map(
    tasks.map((task) => [
      sourceKey(
        config.topics.find(
          (topic, index) => topicKey(topic, index) === task.topicRootId,
        )?.paceGroup ?? '',
        task.messageIds[0],
      ),
      task,
    ]),
  );
  const confirmedTaskPosterKeys = new Set(
    tasks
      .filter((task) => task.classification === 'reading_task')
      .map((task) => `${task.topicRootId}:${task.senderId}`),
  );
  const hasAmbiguousAssignmentFields = (caption: string) => {
    const ranges = caption.match(
      /(?:(?:pages?|pgs?|page(?:\s*number)?|english(?:\s+version)?(?:\s+readers?)?|ገፅ|ገጽ)[^\d]{0,24})?\d{1,4}\s*(?:to|_|-|–|—)\s*\d{1,4}/giu,
    );
    const days = caption.match(
      /(?:\bday\s*[-=:]?\s*|(?:^|\s)#\s*|ቀን\s*[:=]?\s*)\d{1,4}/giu,
    );
    return (ranges?.length ?? 0) > 1 || (days?.length ?? 0) > 1;
  };
  for (const planned of plan.tasks) {
    const hasParserIssue = planned.issues.some((issue) =>
      [
        'BOOK_NOT_FOUND',
        'BOOK_AMBIGUOUS',
        'RANGE_MISSING',
        'RANGE_INVALID',
      ].includes(issue.code),
    );
    if (
      planned.classification !== 'possible_reading_task' &&
      !hasParserIssue &&
      !hasAmbiguousAssignmentFields(planned.caption)
    ) {
      continue;
    }
    const topic = config.topics.find(
      (candidate, index) => topicKey(candidate, index) === planned.topicRootId,
    );
    const task = topic
      ? taskByKey.get(sourceKey(topic.paceGroup, planned.messageIds[0]))
      : undefined;
    if (
      task &&
      (confirmedTaskPosterKeys.has(`${task.topicRootId}:${task.senderId}`) ||
        matchBookInCaption(task.caption, config.books).kind === 'matched')
    ) {
      addFallback(
        { kind: 'task', task, topicRootId: planned.topicRootId },
        task.caption,
        task.messageIds,
        task.unixTime,
        task.postingDate,
      );
    }
  }

  let aiFallbackSummary: {
    status: 'disabled' | 'no_candidates' | 'completed';
    model: string;
    candidates: number;
    messagesSent: number;
    tasksAccepted: number;
    messagesRejected: number;
  } = {
    status: values['no-ai'] ? 'disabled' : 'no_candidates',
    model: process.env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash-lite',
    candidates: fallbackInputs.length,
    messagesSent: 0,
    tasksAccepted: 0,
    messagesRejected: 0,
  };

  if (!values['no-ai'] && fallbackInputs.length > 0) {
    console.log(
      `Gemini fallback: processing ${fallbackInputs.length} candidate message(s) in batches of 25, without a fixed pause between successful calls.`,
    );
    const aiResults = await parseMessagesWithGemini(fallbackInputs, config);
    for (const result of aiResults) {
      const key = sourceKey(result.paceGroup, result.id);
      const source = fallbackSources.get(key);
      if (!source) {
        throw new Error(
          `Gemini returned an unknown message id ${result.id} for ${result.paceGroup}.`,
        );
      }

      if (source.kind === 'task') {
        const index = tasks.indexOf(source.task);
        if (index < 0) {
          throw new Error(
            `Gemini result for message ${result.id} no longer matches an extracted task.`,
          );
        }
        if (result.isTask) {
          source.task.classification = 'reading_task';
          source.task.aiParsed = {
            reason: result.reason,
            bookTitle: result.bookTitle,
            dayNumber: result.dayNumber,
            startPage: result.startPage,
            endPage: result.endPage,
          };
          source.task.reasons.push(`Gemini: ${result.reason}`);
          aiFallbackSummary.tasksAccepted += 1;
        } else {
          tasks.splice(index, 1);
          rejected.push({
            messageIds: source.task.messageIds,
            topicRootId: source.task.topicRootId,
            senderId: source.task.senderId,
            unixTime: source.task.unixTime,
            postingDate: source.task.postingDate,
            caption: source.task.caption,
            contentHtml: source.task.contentHtml,
            imagePaths: source.task.imagePaths,
            score: source.task.score,
            reasons: [...source.task.reasons, `Gemini: ${result.reason}`],
            snippet: source.task.caption.replace(/\s+/g, ' ').slice(0, 80),
            classification: 'not_a_task',
          });
          aiFallbackSummary.messagesRejected += 1;
        }
      }
    }
    aiFallbackSummary = {
      ...aiFallbackSummary,
      status: 'completed',
      messagesSent: fallbackInputs.length,
    };
    plan = buildImportPlan(tasks, config, planOptions);
    console.log(
      `Gemini fallback: ${fallbackInputs.length} message(s) processed, ${aiFallbackSummary.tasksAccepted} confirmed task(s), ${aiFallbackSummary.messagesRejected} unrelated message(s).`,
    );
  } else if (values['no-ai']) {
    console.log(
      `Gemini fallback disabled by --no-ai; ${fallbackInputs.length} candidate message(s) would have been sent.`,
    );
  } else {
    console.log(
      'Gemini fallback: no unresolved messages matched the review filter.',
    );
  }
  const exportDir = exportRoot;

  // ── Report ───────────────────────────────────────────────────────────────
  console.log('');
  for (const line of sources) console.log(`Read ${line}`);
  console.log(`Reading schedule candidates: ${tasks.length}`);
  if (skipped.length > 0) {
    console.log(`Messages skipped before Gemini: ${skipped.length}`);
    const byReason = new Map<string, number>();
    for (const s of skipped) {
      byReason.set(s.reason, (byReason.get(s.reason) ?? 0) + 1);
    }
    for (const [reason, n] of byReason)
      console.log(`  skipped ${n} message(s): ${reason}`);
  }
  for (const [rootId, n] of plan.unmappedTopics) {
    const title = topicTitles.get(rootId);
    console.log(
      `  ${n} task(s) in topic ${rootId}${title ? ` ("${title}")` : ''} are not in the config and were ignored`,
    );
  }

  const describe = (t: PlannedTask) =>
    `msg ${t.messageIds.join('+')} · ${t.scheduledDate} · ${t.bookTitle ?? '??'} step ${t.stepNumber ?? '?'} · EN ${t.startPage ?? '?'}-${t.endPage ?? '?'}` +
    (t.amharicStartPage !== null && t.amharicEndPage !== null
      ? ` · AM ${t.amharicStartPage}-${t.amharicEndPage}`
      : '');

  config.topics.forEach((topic, index) => {
    const key = topicKey(topic, index);
    const rows = plan.tasks.filter((t) => t.topicRootId === key);
    const ok = rows.filter((t) => t.status === 'ok').length;
    console.log(
      `\n▸ ${topic.paceGroup} (pace ${topic.maxPages}): ${rows.length} task(s), ${ok} ready, ${rows.length - ok} need attention`,
    );
    const perBook = new Map<string, number>();
    for (const t of rows) {
      if (t.bookTitle)
        perBook.set(t.bookTitle, (perBook.get(t.bookTitle) ?? 0) + 1);
    }
    for (const [book, n] of perBook) console.log(`    ${book}: ${n}`);
    for (const t of rows) {
      for (const issue of t.issues) {
        const mark = issue.level === 'error' ? '✗' : '!';
        console.log(`  ${mark} ${describe(t)}\n      ${issue.message}`);
      }
    }
  });

  if (plan.pageCountHints.size > 0) {
    console.log('\nPage counts worked out from finished books:');
    for (const [title, hint] of plan.pageCountHints) {
      console.log(`    ${title}: ${hint.pageCount} (${hint.note})`);
    }
  }

  const ready = plan.tasks.filter((t) => t.status === 'ok').length;
  console.log(
    `\nPlan: ${ready} ready, ${plan.tasks.length - ready} skipped (✗ above).`,
  );

  const tasksByPaceGroup = Object.fromEntries(
    config.topics.map((topic, index) => {
      const key = topicKey(topic, index);
      return [
        topic.paceGroup,
        plan.tasks
          .filter((t) => t.topicRootId === key)
          .map((task) => ({
            classification: task.classification,
            isTask: task.classification === 'reading_task',
            status: task.status,
            parsedBy: task.parsedBy,
            aiReason: task.aiReason,
            messageIds: task.messageIds,
            postedAtUnix: task.postedAtUnix,
            postingDate: task.postingDate ?? null,
            scheduledDate: task.scheduledDate,
            originalCaption: task.caption,
            formattedTelegramHtml: task.contentHtml,
            imagePaths: task.imagePaths,
            missingImages: task.missingImages,
            extraImages: task.extraImages,
            bookTitle: task.bookTitle,
            dayNumber: task.sourceDayNumber,
            batchDayNumber: task.batchDayNumber,
            curriculumStepNumber: task.stepNumber,
            startPage: task.startPage,
            endPage: task.endPage,
            amharicStartPage: task.amharicStartPage,
            amharicEndPage: task.amharicEndPage,
            rangeSource: task.rangeSource,
            warnings: task.issues
              .filter((issue) => issue.level === 'warning')
              .map((issue) => ({ code: issue.code, message: issue.message })),
            errors: task.issues
              .filter((issue) => issue.level === 'error')
              .map((issue) => ({ code: issue.code, message: issue.message })),
          })),
      ];
    }),
  );

  const uncertainMessages = plan.tasks
    .filter((task) => task.classification === 'possible_reading_task')
    .map((task) => ({
      isTask: task.classification === 'reading_task',
      parsedBy: task.parsedBy,
      aiReason: task.aiReason,
      paceGroup: task.paceGroup,
      messageIds: task.messageIds,
      classification: 'possible_reading_task',
      postedAtUnix: task.postedAtUnix,
      postingDate: task.postingDate ?? null,
      originalCaption: task.caption,
      formattedTelegramHtml: task.contentHtml,
      imagePaths: task.imagePaths,
      missingImages: task.missingImages,
      bookTitle: task.bookTitle,
      dayNumber: task.sourceDayNumber,
      startPage: task.startPage,
      endPage: task.endPage,
      amharicStartPage: task.amharicStartPage,
      amharicEndPage: task.amharicEndPage,
      reason:
        task.issues.find((issue) => issue.code === 'POSSIBLE_READING_TASK')
          ?.message ?? 'The assignment could not be confirmed.',
    }));
  rejected.sort(
    (a, b) =>
      a.topicRootId - b.topicRootId ||
      a.unixTime - b.unixTime ||
      a.messageIds[0] - b.messageIds[0],
  );
  const notATaskMessages = rejected.map((post) => ({
    paceGroup:
      config.topics.find(
        (topic, index) => topicKey(topic, index) === post.topicRootId,
      )?.paceGroup ?? null,
    classification: 'not_a_task' as const,
    messageIds: post.messageIds,
    senderId: post.senderId,
    postedAtUnix: post.unixTime,
    postingDate: post.postingDate ?? null,
    originalCaption: post.caption,
    formattedTelegramHtml: post.contentHtml,
    imagePaths: post.imagePaths,
    parsedBy: post.reasons.some((reason) => reason.startsWith('Gemini:'))
      ? 'ai'
      : 'pattern',
    aiReason:
      post.reasons.find((reason) => reason.startsWith('Gemini:'))?.slice(7) ??
      null,
    reason: post.reasons.join('; ') || 'No reading-assignment signal found.',
  }));

  const countsByPaceGroup = Object.fromEntries(
    config.topics.map((topic, index) => {
      const key = topicKey(topic, index);
      const rows = plan.tasks.filter((t) => t.topicRootId === key);
      return [
        topic.paceGroup,
        {
          readingTasks: rows.filter((t) => t.classification === 'reading_task')
            .length,
          possibleTasks: rows.filter(
            (t) => t.classification === 'possible_reading_task',
          ).length,
          unrelatedMessages: rejected.filter(
            (post) =>
              post.topicRootId === key && post.classification === 'not_a_task',
          ).length,
          attendanceMessages: rejected.filter(
            (post) =>
              post.topicRootId === key &&
              post.reasons.includes(
                'attendance report, not a curriculum assignment',
              ),
          ).length,
        },
      ];
    }),
  );

  const authorsByBook = new Map<string, Map<string, string>>();
  for (const task of plan.tasks) {
    if (task.classification !== 'reading_task' || !task.bookTitle) continue;
    const author = extractLabeledAuthor(task.caption);
    if (!author) continue;
    const observations = authorsByBook.get(task.bookTitle) ?? new Map();
    observations.set(author.normalize('NFKC').toLowerCase(), author);
    authorsByBook.set(task.bookTitle, observations);
  }

  const catalogWarnings: Array<{
    level: 'warning';
    code: string;
    message: string;
  }> = [];
  const catalogForImport = [...config.books]
    .sort((a, b) => a.order - b.order)
    .map((book) => {
      const hint = plan.pageCountHints.get(book.title);
      const observedAuthors = [
        ...(authorsByBook.get(book.title)?.values() ?? []),
      ];
      const author =
        book.author ??
        (observedAuthors.length === 1 ? observedAuthors[0] : undefined);
      if (observedAuthors.length > 1) {
        catalogWarnings.push({
          level: 'warning',
          code: 'BOOK_AUTHOR_CONFLICT',
          message: `"${book.title}" has multiple explicitly labeled authors (${observedAuthors.join(', ')}); no author was inferred.`,
        });
      } else if (
        book.author &&
        observedAuthors.length === 1 &&
        observedAuthors[0].normalize('NFKC').toLowerCase() !==
          book.author.normalize('NFKC').toLowerCase()
      ) {
        catalogWarnings.push({
          level: 'warning',
          code: 'BOOK_AUTHOR_CONFIG_CONFLICT',
          message: `"${book.title}" is configured with author "${book.author}", but a task labels "${observedAuthors[0]}"; the configured value is retained.`,
        });
      }
      return {
        ...book,
        author,
        pageCount: book.pageCount ?? hint?.pageCount ?? null,
        pageCountSource: book.pageCount
          ? 'config'
          : hint
            ? 'inferred_from_completed_tasks'
            : null,
      };
    });
  const importConfig: ImportConfig = {
    ...config,
    books: config.books.map((book) => {
      const exportedBook = catalogForImport.find(
        (candidate) => candidate.title === book.title,
      );
      return {
        ...book,
        author: exportedBook?.author,
      };
    }),
  };

  const pageCountHints = [...plan.pageCountHints.entries()];

  const dump = {
    batch: {
      name: config.batch,
      action: 'create_manually_before_apply',
    },
    catalog: catalogForImport,
    paceGroups: config.topics.map((topic, index) => ({
      paceGroup: topic.paceGroup,
      minPages: topic.minPages,
      maxPages: topic.maxPages,
      exportDir: topic.exportDir ?? null,
      telegram: telegramSources.get(topicKey(topic, index)) ?? null,
      action: topic.storeDailyTasks
        ? 'create_if_missing_when_applied'
        : 'task_bank_only',
    })),
    curriculumSteps: plan.tasks
      .filter(
        (task) =>
          task.status === 'ok' &&
          task.classification === 'reading_task' &&
          task.bookTitle !== null &&
          task.startPage !== null &&
          task.endPage !== null,
      )
      .map((task) => ({
        paceGroup: task.paceGroup,
        bookTitle: task.bookTitle,
        paceSize: task.maxPages,
        stepNumber: task.stepNumber,
        startPage: task.startPage,
        endPage: task.endPage,
        amharicStartPage: task.amharicStartPage,
        amharicEndPage: task.amharicEndPage,
        contentHtml: task.contentHtml,
        imagePath: task.imagePath,
        imagePaths: task.imagePaths,
        missingImages: task.missingImages,
        messageIds: task.messageIds,
      })),
    databasePreparation: {
      applyCommand: 'rerun with --apply after creating the batch manually',
      batchMustExist: true,
      paceGroupsCreatedByImporter: true,
      catalogPageCountPolicy:
        'Use configured totals; otherwise infer only from completed task sequences.',
    },
    aiFallback: aiFallbackSummary,
    tasksByPaceGroup,
    classificationResults: {
      byPaceGroup: countsByPaceGroup,
    },
    warnings: [
      ...plan.tasks.flatMap((task) =>
        task.issues
          .filter((issue) => issue.level === 'warning')
          .map((issue) => ({
            paceGroup: task.paceGroup,
            messageIds: task.messageIds,
            code: issue.code,
            message: issue.message,
          })),
      ),
      ...catalogWarnings,
    ],
    errors: plan.tasks.flatMap((task) =>
      task.issues
        .filter((issue) => issue.level === 'error')
        .map((issue) => ({
          paceGroup: task.paceGroup,
          messageIds: task.messageIds,
          code: issue.code,
          message: issue.message,
        })),
    ),
    uncertainMessages,
    notATaskMessages,
    pageCountHints: pageCountHints.map(([title, hint]) => ({ title, ...hint })),
  };

  const reportPath = values.report ?? 'telegram-import/import-dump.json';
  writeFileSync(reportPath, JSON.stringify(dump, null, 2));
  console.log(`Import dump written to ${reportPath}`);

  if (values['parse-only']) {
    console.log('\n--parse-only: database not touched.\n');
    return;
  }

  // ── Database ─────────────────────────────────────────────────────────────
  async function writeToDatabase() {
    // Loaded lazily so --parse-only works without DATABASE_URL.
    const { applyImportPlan } = await import('@/tools/telegram-import/apply');

    console.log(
      values.apply
        ? '\nApplying…\n'
        : '\nDry run against the database (nothing is written):\n',
    );
    const result = await applyImportPlan(plan, importConfig, {
      apply: values.apply,
      exportDir,
    });

    for (const line of result.lines) {
      const prefix =
        line.level === 'error' ? '✗' : line.level === 'warning' ? '!' : '·';
      console.log(`${prefix} ${line.text}`);
    }

    const c = result.counts;
    console.log(
      `\n${values.apply ? 'Done' : 'Dry run'}: ${c.tasksCreated} task(s) ${values.apply ? 'created' : 'would be created'} ` +
        `(${c.stepsCreated} new step(s), ${c.stepsReused} reused), ${c.tasksAlreadyImported} already imported, ${c.tasksFailed} failed` +
        (values.apply
          ? `, ${c.booksCreated} book(s) and ${c.groupsCreated} pace group(s) created.`
          : '.'),
    );
    if (!values.apply) console.log('Add --apply to write these changes.\n');
    process.exit(c.tasksFailed > 0 ? 2 : 0);
  }

  await writeToDatabase();
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
