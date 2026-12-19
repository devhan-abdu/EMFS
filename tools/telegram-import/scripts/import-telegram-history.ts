import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  parseImportConfig,
  topicKey,
  type ImportConfig,
  type ImportTopicConfig,
} from '@/tools/telegram-import/config';
import {
  extractTaskMessages,
  findTopicTitles,
  loadChatMessages,
  resolveTopicRoot,
  type RawMessage,
} from '@/tools/telegram-import/parse-export';
import {
  parseTopicHistory,
  summarizeAttendance,
  type AttendanceGroupSummary,
  type HistoryAiCandidate,
  type HistoryParseResult,
} from '@/tools/telegram-import/history-parser';
import { parseHistoryMessagesWithGemini } from '@/tools/telegram-import/history-gemini-fallback';
import type {
  HistorySyncBatch,
  TaskPosterEvidence,
} from '@/tools/telegram-import/history-sync';

type CliOptions = {
  exportRoot: string;
  batch1Config: string;
  batch2Config: string;
  chat?: string;
  apply: boolean;
  dryRun: boolean;
  parseOnly: boolean;
  historyOnly: boolean;
  noAi: boolean;
  report?: string;
};

type TaskReportRow = {
  paceGroup: string;
  scheduledDate: string;
  dayNumber: number | null;
  bookTitle: string | null;
  startPage: number | null;
  endPage: number | null;
  amharicStartPage: number | null;
  amharicEndPage: number | null;
  status: string;
  messageIds: number[];
};

type TaskReport = {
  readyTasks: number;
  taskMessages: number;
  rows: TaskReportRow[];
};

type HistoryInput = {
  batch: HistorySyncBatch;
  aiCandidates: HistoryAiCandidate[];
  messagesScanned: number;
  serviceMessages: number;
  inspirationQuotes: number;
};

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

function parseCliOptions(): CliOptions {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'export-root': { type: 'string', default: 'telegram-import/export' },
      'batch1-config': {
        type: 'string',
        default: 'telegram-import/config.json',
      },
      'batch2-config': {
        type: 'string',
        default: 'telegram-import/batch2-config.json',
      },
      chat: { type: 'string' },
      apply: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      'parse-only': { type: 'boolean', default: false },
      'history-only': { type: 'boolean', default: false },
      'no-ai': { type: 'boolean', default: false },
      report: { type: 'string' },
    },
  });

  if (positionals.length > 0) {
    fail('Unexpected positional arguments. Use --help for supported options.');
  }
  if (values.apply && (values['parse-only'] || values['dry-run'])) {
    fail('--apply cannot be combined with --dry-run or --parse-only.');
  }

  return {
    exportRoot: path.resolve(values['export-root']),
    batch1Config: path.resolve(values['batch1-config']),
    batch2Config: path.resolve(values['batch2-config']),
    chat: values.chat,
    apply: values.apply,
    dryRun: values['dry-run'],
    parseOnly: values['parse-only'],
    historyOnly: values['history-only'],
    noAi: values['no-ai'],
    report: values.report ? path.resolve(values.report) : undefined,
  };
}

function readConfig(file: string): ImportConfig {
  if (!existsSync(file)) fail(`Import config not found: ${file}`);
  return parseImportConfig(JSON.parse(readFileSync(file, 'utf8')));
}

function readExport(
  exportRoot: string,
  topic: ImportTopicConfig,
  chatName?: string,
) {
  const directory = topic.exportDir
    ? path.join(exportRoot, topic.exportDir)
    : exportRoot;
  const file = path.join(directory, 'result.json');
  if (!existsSync(file)) fail(`result.json not found in ${directory}`);
  return loadChatMessages(JSON.parse(readFileSync(file, 'utf8')), chatName);
}

function senderName(message: RawMessage | undefined): string | null {
  if (!message) return null;
  for (const candidate of [message.from, message.from_name]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

function mergeParseResults(
  into: HistoryParseResult,
  from: HistoryParseResult,
): void {
  into.reflections.push(...from.reflections);
  into.attendanceEvidence.push(...from.attendanceEvidence);
  into.issues.push(...from.issues);
  into.aiCandidates.push(...from.aiCandidates);
  for (const key of Object.keys(into.counts) as Array<
    keyof HistoryParseResult['counts']
  >) {
    into.counts[key] += from.counts[key];
  }
}

function emptyParseResult(): HistoryParseResult {
  return {
    reflections: [],
    attendanceEvidence: [],
    issues: [],
    aiCandidates: [],
    counts: {
      messagesScanned: 0,
      serviceMessages: 0,
      inspirationQuotes: 0,
      shortMessages: 0,
      chatter: 0,
    },
  };
}

function collectTopicInputs(
  config: ImportConfig,
  options: CliOptions,
): HistoryInput {
  const parsed = emptyParseResult();
  const posterEvidence = new Map<string, TaskPosterEvidence>();
  const combinedTopics = config.topics
    .map((topic, index) => ({ topic, index }))
    .filter(({ topic }) => !topic.exportDir);
  let messagesScanned = 0;
  let serviceMessages = 0;

  const processTopic = (
    topic: ImportTopicConfig,
    index: number,
    messages: RawMessage[],
    chatId: string | null,
    configuredRootIds: number[],
    singleTopic: boolean,
  ) => {
    const key = topicKey(topic, index);
    const extracted = extractTaskMessages(messages, {
      minTaskScore: config.minTaskScore,
      minimumTaskLength: 30,
      configuredRootIds,
      ...(singleTopic ? { singleTopicKey: key } : {}),
    });
    const confirmedTaskPosterIds = new Set(
      extracted.tasks
        .filter((task) => task.classification === 'reading_task')
        .map((task) => task.senderId),
    );
    const sourceById = new Map(
      messages.map((message) => [message.id, message]),
    );

    for (const task of extracted.tasks) {
      if (task.classification !== 'reading_task') continue;
      const sourceKey = `${key}:${task.senderId}`;
      const existing = posterEvidence.get(sourceKey);
      if (existing) {
        existing.telegramMessageIds.push(...task.messageIds);
      } else {
        posterEvidence.set(sourceKey, {
          batchName: config.batch,
          paceGroup: topic.paceGroup,
          topicKey: key,
          senderId: task.senderId,
          senderName: senderName(sourceById.get(task.messageIds[0])),
          telegramMessageIds: [...task.messageIds],
        });
      }
    }

    mergeParseResults(
      parsed,
      parseTopicHistory({
        batchName: config.batch,
        paceGroup: topic.paceGroup,
        topicKey: key,
        telegramChatId: chatId,
        messages,
        books: config.books,
        confirmedTaskPosterIds,
        excludedMessageIds: new Set(
          extracted.tasks.flatMap((task) => task.messageIds),
        ),
      }),
    );
  };

  for (const [index, topic] of config.topics.entries()) {
    if (!topic.exportDir) continue;
    const chat = readExport(options.exportRoot, topic, options.chat);
    messagesScanned += chat.messages.length;
    serviceMessages += chat.messages.filter((m) => m.type === 'service').length;
    processTopic(topic, index, chat.messages, chat.chatId, [], true);
  }

  if (combinedTopics.length > 0) {
    const first = combinedTopics[0];
    const chat = readExport(options.exportRoot, first.topic, options.chat);
    messagesScanned += chat.messages.length;
    serviceMessages += chat.messages.filter((m) => m.type === 'service').length;
    const topicTitles = findTopicTitles(chat.messages);
    const roots = new Set([
      ...topicTitles.keys(),
      ...combinedTopics.map(({ topic }) => topic.rootId!),
    ]);
    const byId = new Map(chat.messages.map((message) => [message.id, message]));
    const grouped = new Map<number, RawMessage[]>();

    for (const message of chat.messages) {
      if (message.type !== 'message') continue;
      const root = resolveTopicRoot(message, byId, roots);
      if (root === null) continue;
      const topicMessages = grouped.get(root) ?? [];
      topicMessages.push(message);
      grouped.set(root, topicMessages);
    }

    for (const { topic, index } of combinedTopics) {
      processTopic(
        topic,
        index,
        grouped.get(topic.rootId!) ?? [],
        chat.chatId,
        [topic.rootId!],
        false,
      );
    }
  }

  return {
    batch: {
      config,
      reflections: parsed.reflections,
      attendanceEvidence: parsed.attendanceEvidence,
      taskPosters: [...posterEvidence.values()].map((poster) => ({
        ...poster,
        telegramMessageIds: [...new Set(poster.telegramMessageIds)].sort(
          (a, b) => a - b,
        ),
      })),
      issues: parsed.issues,
    },
    aiCandidates: parsed.aiCandidates,
    messagesScanned,
    serviceMessages,
    inspirationQuotes: parsed.counts.inspirationQuotes,
  };
}

async function applyHistoryAiFallback(
  historyInputs: HistoryInput[],
  noAi: boolean,
): Promise<{
  candidates: number;
  reflectionsAccepted: number;
  attendanceAccepted: number;
  rejected: number;
  unrelated: number;
}> {
  const summary = {
    candidates: historyInputs.reduce(
      (count, input) => count + input.aiCandidates.length,
      0,
    ),
    reflectionsAccepted: 0,
    attendanceAccepted: 0,
    rejected: 0,
    unrelated: 0,
  };
  if (summary.candidates === 0) {
    console.log('\nHistory AI fallback: no uncertain reflection/attendance posts.');
    return summary;
  }
  if (noAi) {
    console.log(
      `\nHistory AI fallback disabled by --no-ai; ${summary.candidates} candidate message(s) need review.`,
    );
    return summary;
  }

  for (const input of historyInputs) {
    if (input.aiCandidates.length === 0) continue;
    const results = await parseHistoryMessagesWithGemini(
      input.aiCandidates,
      input.batch.config,
    );
    const candidatesById = new Map(
      input.aiCandidates.map((candidate) => [
        candidate.telegramMessageId,
        candidate,
      ]),
    );
    for (const result of results) {
      const candidate = candidatesById.get(result.id);
      if (!candidate) {
        throw new Error(
          `History AI result refers to unknown message ${result.id}.`,
        );
      }
      if (result.kind === 'not_history') {
        summary.unrelated += 1;
        continue;
      }
      if (!result.accepted || !result.bookTitle || result.attendanceNumber === null) {
        summary.rejected += 1;
        input.batch.issues.push({
          batchName: candidate.batchName,
          paceGroup: candidate.paceGroup,
          topicKey: candidate.topicKey,
          telegramMessageId: candidate.telegramMessageId,
          reason:
            result.rejectionReason ??
            'AI could not verify enough explicit evidence to import this post.',
        });
        continue;
      }

      const source =
        result.kind === 'group_attendance' ? 'pace_admin' : 'member_reflection';
      input.batch.attendanceEvidence.push({
        batchName: candidate.batchName,
        paceGroup: candidate.paceGroup,
        topicKey: candidate.topicKey,
        bookTitle: result.bookTitle,
        attendanceNumber: result.attendanceNumber,
        senderId: candidate.senderId,
        telegramMessageId: candidate.telegramMessageId,
        source,
      });
      if (source === 'member_reflection') {
        input.batch.reflections.push({
          batchName: candidate.batchName,
          paceGroup: candidate.paceGroup,
          topicKey: candidate.topicKey,
          bookTitle: result.bookTitle,
          attendanceNumber: result.attendanceNumber,
          senderId: candidate.senderId,
          senderName: candidate.senderName,
          telegramChatId: candidate.telegramChatId,
          telegramMessageId: candidate.telegramMessageId,
          postedAt: candidate.postedAt,
          content: candidate.content,
        });
        summary.reflectionsAccepted += 1;
      } else {
        summary.attendanceAccepted += 1;
      }
    }
  }

  console.log(
    `\nHistory AI fallback: reviewed ${summary.candidates} candidate(s); accepted ${summary.reflectionsAccepted} member reflection(s) and ${summary.attendanceAccepted} group attendance post(s); rejected ${summary.rejected} for insufficient evidence; classified ${summary.unrelated} as unrelated.`,
  );
  return summary;
}

function taskReportFromFile(file: string): TaskReport {
  const dump = JSON.parse(readFileSync(file, 'utf8')) as {
    tasksByPaceGroup?: Record<string, unknown>;
  };
  const rows: TaskReportRow[] = [];
  for (const [paceGroup, rawTasks] of Object.entries(
    dump.tasksByPaceGroup ?? {},
  )) {
    if (!Array.isArray(rawTasks)) continue;
    for (const rawTask of rawTasks) {
      if (!rawTask || typeof rawTask !== 'object') continue;
      const task = rawTask as Record<string, unknown>;
      const messageIds = Array.isArray(task.messageIds)
        ? task.messageIds.filter(
            (id): id is number =>
              typeof id === 'number' && Number.isSafeInteger(id),
          )
        : [];
      rows.push({
        paceGroup,
        scheduledDate:
          typeof task.scheduledDate === 'string' ? task.scheduledDate : '',
        dayNumber: typeof task.dayNumber === 'number' ? task.dayNumber : null,
        bookTitle: typeof task.bookTitle === 'string' ? task.bookTitle : null,
        startPage: typeof task.startPage === 'number' ? task.startPage : null,
        endPage: typeof task.endPage === 'number' ? task.endPage : null,
        amharicStartPage:
          typeof task.amharicStartPage === 'number'
            ? task.amharicStartPage
            : null,
        amharicEndPage:
          typeof task.amharicEndPage === 'number' ? task.amharicEndPage : null,
        status: typeof task.status === 'string' ? task.status : 'unknown',
        messageIds,
      });
    }
  }
  return {
    readyTasks: rows.filter((row) => row.status === 'ok').length,
    taskMessages: rows
      .filter((row) => row.status === 'ok')
      .reduce((sum, row) => sum + row.messageIds.length, 0),
    rows,
  };
}

function printTaskTable(rows: TaskReportRow[]): void {
  console.log('\nDetected daily tasks:');
  console.log(
    'Pace group | Date | Day # | Book | EN pages | AM pages | Status',
  );
  for (const row of rows) {
    console.log(
      [
        row.paceGroup,
        row.scheduledDate || 'unknown',
        row.dayNumber ?? '?',
        row.bookTitle ?? 'unmatched',
        `${row.startPage ?? '?'}-${row.endPage ?? '?'}`,
        row.amharicStartPage !== null && row.amharicEndPage !== null
          ? `${row.amharicStartPage}-${row.amharicEndPage}`
          : '—',
        row.status,
      ].join(' | '),
    );
  }
}

function printAttendanceSummaries(summaries: AttendanceGroupSummary[]): void {
  if (summaries.length === 0) {
    console.log(
      '\nNo explicit attendance numbers were matched to configured books.',
    );
    return;
  }
  console.log('\nInferred attendance estimates and member shortfalls:');
  for (const summary of summaries) {
    console.log(
      `  ${summary.batchName} / ${summary.paceGroup} / ${summary.bookTitle}: expected ${summary.expectedAttendance}`,
    );
    for (const member of summary.memberShortfalls) {
      console.log(
        `    ${member.member}: submitted ${member.submittedNumbers.join(', ') || 'none'}; missing ${member.missingNumbers}`,
      );
    }
  }
}

function runTaskImporter(
  options: CliOptions,
  configPath: string,
  reportPath: string,
): void {
  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  const args = [
    'import:tasks',
    options.exportRoot,
    '--config',
    configPath,
    '--report',
    reportPath,
  ];
  if (options.chat) args.push('--chat', options.chat);
  if (options.apply) args.push('--apply');
  if (options.parseOnly) args.push('--parse-only');
  if (options.noAi) args.push('--no-ai');

  const child = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });
  if (child.error) throw child.error;
  if (child.status !== 0) {
    throw new Error(
      `Task import failed for ${configPath} with exit code ${child.status ?? 'unknown'}.`,
    );
  }
}

async function main(): Promise<void> {
  const options = parseCliOptions();
  const configPaths = [options.batch1Config, options.batch2Config];
  const configs = configPaths.map(readConfig);
  const historyInputs = configs.map((config) =>
    collectTopicInputs(config, options),
  );
  const historyAiSummary = await applyHistoryAiFallback(
    historyInputs,
    options.noAi,
  );
  const tempDir = mkdtempSync(
    path.join(os.tmpdir(), 'telegram-history-import-'),
  );

  try {
    const taskReports: TaskReport[] = [];
    if (options.historyOnly) {
      console.log('\n--history-only: task imports skipped.\n');
    } else {
      for (const [index, configPath] of configPaths.entries()) {
        const reportPath = path.join(tempDir, `batch-${index + 1}.json`);
        runTaskImporter(options, configPath, reportPath);
        taskReports.push(taskReportFromFile(reportPath));
      }
    }

    const historyBatches = historyInputs.map((input) => input.batch);
    const history = options.parseOnly
      ? null
      : await (
          await import('@/tools/telegram-import/history-sync')
        ).syncTelegramHistory(historyBatches, { apply: options.apply });
    const allTaskRows = taskReports.flatMap((report) => report.rows);
    printTaskTable(allTaskRows);

    const taskCount = taskReports.reduce(
      (sum, report) => sum + report.readyTasks,
      0,
    );
    const taskMessageCount = taskReports.reduce(
      (sum, report) => sum + report.taskMessages,
      0,
    );
    const messageCount = historyInputs.reduce(
      (sum, input) => sum + input.messagesScanned,
      0,
    );
    const serviceCount = historyInputs.reduce(
      (sum, input) => sum + input.serviceMessages,
      0,
    );
    const inspirationCount = historyInputs.reduce(
      (sum, input) => sum + input.inspirationQuotes,
      0,
    );
    const reflectionCount = historyBatches.reduce(
      (sum, batch) => sum + batch.reflections.length,
      0,
    );
    const adminAttendanceCount = historyBatches.reduce(
      (sum, batch) =>
        sum +
        batch.attendanceEvidence.filter(
          (evidence) => evidence.source === 'pace_admin',
        ).length,
      0,
    );
    const chatterCount = Math.max(
      0,
      messageCount -
        serviceCount -
        inspirationCount -
        taskMessageCount -
        reflectionCount -
        adminAttendanceCount,
    );

    console.log('\nImport summary:');
    console.log(`  Total messages scanned: ${messageCount}`);
    if (options.historyOnly) {
      console.log('  Daily task import: skipped');
    } else {
      console.log(`  Daily tasks successfully extracted: ${taskCount}`);
      console.log(`  Ignored inspiration quotes: ${inspirationCount}`);
      console.log(
        `  Ignored chatter / service messages: ${chatterCount} / ${serviceCount}`,
      );
    }
    console.log(`  Public book reflections detected: ${reflectionCount}`);
    console.log(
      `  Confirmed pace-admin posters: ${historyBatches.reduce((sum, batch) => sum + batch.taskPosters.length, 0)}`,
    );
    printAttendanceSummaries(
      history?.attendance ?? summarizeAttendance(historyBatches),
    );

    if (history) {
      for (const line of history.lines) {
        const prefix =
          line.level === 'error' ? '✗' : line.level === 'warning' ? '!' : '·';
        console.log(`${prefix} ${line.text}`);
      }
      const mode = options.apply ? 'Imported' : 'Would import';
      console.log(
        `\n${mode}: ${history.counts.profilesCreated} new profiles, ${history.counts.batchMembershipsCreated} batch memberships, ${history.counts.paceGroupMembershipsCreated} pace-group memberships, ${history.counts.paceAdminAssignmentsCreated} pace-admin assignments, ${history.counts.reflectionsCreated} reflections; ${history.counts.reflectionsAlreadyImported} reflections already present, ${history.counts.conflicts} conflicts.`,
      );
    }

    if (options.report) {
      const report = {
        taskSummary: options.historyOnly
          ? null
          : {
              messagesScanned: messageCount,
              tasksSuccessfullyExtracted: taskCount,
              taskRows: allTaskRows,
              ignoredInspirationQuotes: inspirationCount,
              ignoredChatter: chatterCount,
              ignoredServiceMessages: serviceCount,
            },
        historySummary: {
          reflectionsDetected: reflectionCount,
          aiFallback: historyAiSummary,
          confirmedPaceAdminPosters: historyBatches.flatMap((batch) =>
            batch.taskPosters.map(
              ({ senderId, paceGroup, telegramMessageIds }) => ({
                senderId,
                paceGroup,
                telegramMessageIds,
              }),
            ),
          ),
          attendance: history?.attendance ?? [],
          issues: historyBatches.flatMap((batch) => batch.issues),
          syncCounts: history?.counts ?? null,
        },
      };
      writeFileSync(options.report, JSON.stringify(report, null, 2));
      console.log(`\nHistory report written to ${options.report}`);
    }
    if (options.parseOnly) {
      console.log('\n--parse-only: database not touched.\n');
    } else if (!options.apply) {
      console.log('\nDry run only. Add --apply to write the import.\n');
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
