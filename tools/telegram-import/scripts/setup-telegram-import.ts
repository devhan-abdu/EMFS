import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/db';
import {
  batchAdmins,
  batches,
  books,
  catalogSlots,
  paceGroups,
  profiles,
  telegramChatTopics,
  telegramChats,
} from '@/db/schema';
import { createPaceGroupInTransaction } from '@/lib/services/pace-groups/pace-group';
import {
  memberCanManageTopics,
  toApiChatId,
} from '@/lib/services/telegram/api-port';
import { getTelegramApiPort } from '@/lib/telegram/client';
import { loadChatMessages } from '@/tools/telegram-import/parse-export';
import {
  botApiSupergroupIdFromExport,
  singleExportTopic,
} from '@/tools/telegram-import/setup-metadata';

const dumpSchema = z.object({
  batch: z.object({ name: z.string().trim().min(1) }),
  paceGroups: z
    .array(
      z.object({
        paceGroup: z.string().trim().min(1),
        minPages: z.number().int().positive(),
        maxPages: z.number().int().positive(),
        exportDir: z.string().trim().min(1),
      }),
    )
    .min(1),
});

type TopicSetup = {
  paceGroup: string;
  minPages: number;
  maxPages: number;
  exportDir: string;
  messageThreadId: number;
  topicName: string;
};

type BatchSetup = {
  name: string;
  maxMembers: number;
  exportChatId: string;
  apiChatId: bigint;
  chatType: string;
  exportChatTitle: string;
  topics: TopicSetup[];
};

type VerifiedChat = {
  title: string;
  isForum: true;
  canManageTopics: true;
};

function readBatchSetup(
  dumpPath: string,
  exportRoot: string,
  maxMembers: number,
): BatchSetup {
  const dump = dumpSchema.parse(
    JSON.parse(readFileSync(dumpPath, 'utf8')) as unknown,
  );
  const topics: TopicSetup[] = [];
  let chat:
    | {
        exportChatId: string;
        apiChatId: bigint;
        chatType: string;
        exportChatTitle: string;
      }
    | undefined;

  const seenGroups = new Set<string>();
  const seenThreads = new Set<number>();
  for (const paceGroup of dump.paceGroups) {
    if (paceGroup.minPages > paceGroup.maxPages) {
      throw new Error(
        `${dump.batch.name} / ${paceGroup.paceGroup}: minPages exceeds maxPages.`,
      );
    }

    const groupKey = paceGroup.paceGroup.toLocaleLowerCase();
    if (seenGroups.has(groupKey)) {
      throw new Error(
        `${dump.batch.name} has duplicate pace group "${paceGroup.paceGroup}".`,
      );
    }
    seenGroups.add(groupKey);

    const resultPath = path.join(
      exportRoot,
      paceGroup.exportDir,
      'result.json',
    );
    if (!existsSync(resultPath)) {
      throw new Error(`Telegram export not found: ${resultPath}`);
    }
    const loaded = loadChatMessages(
      JSON.parse(readFileSync(resultPath, 'utf8')) as unknown,
    );
    if (!loaded.chatId || !loaded.chatTitle || !loaded.chatType) {
      throw new Error(
        `${dump.batch.name} / ${paceGroup.paceGroup}: export is missing chat id, title, or type.`,
      );
    }

    const apiChatId = botApiSupergroupIdFromExport(
      loaded.chatId,
      loaded.chatType,
    );
    const topic = singleExportTopic(loaded.messages);

    if (seenThreads.has(topic.messageThreadId)) {
      throw new Error(
        `${dump.batch.name} has duplicate Telegram topic id ${topic.messageThreadId}.`,
      );
    }
    seenThreads.add(topic.messageThreadId);

    if (!chat) {
      chat = {
        exportChatId: loaded.chatId,
        apiChatId,
        chatType: loaded.chatType,
        exportChatTitle: loaded.chatTitle,
      };
    } else if (
      chat.exportChatId !== loaded.chatId ||
      chat.chatType !== loaded.chatType
    ) {
      throw new Error(
        `${dump.batch.name} pace-group exports do not belong to the same Telegram supergroup.`,
      );
    }

    topics.push({
      paceGroup: paceGroup.paceGroup,
      minPages: paceGroup.minPages,
      maxPages: paceGroup.maxPages,
      exportDir: paceGroup.exportDir,
      messageThreadId: topic.messageThreadId,
      topicName: topic.name,
    });
  }

  return {
    name: dump.batch.name,
    maxMembers,
    ...chat!,
    topics,
  };
}

async function verifyTelegramGroups(
  plans: BatchSetup[],
  expectedTitles: string[],
): Promise<Map<string, VerifiedChat>> {
  if (expectedTitles.length !== plans.length) {
    throw new Error(
      `--apply requires one --expected-chat-title per dump (${plans.length} expected).`,
    );
  }

  const api = getTelegramApiPort();
  const bot = await api.getMe();
  const verified = new Map<string, VerifiedChat>();

  for (const [index, plan] of plans.entries()) {
    const apiChatId = toApiChatId(plan.apiChatId);
    if (!Number.isSafeInteger(apiChatId)) {
      throw new Error(`Bot API chat id is outside the safe integer range.`);
    }
    const chat = await api.getChat(apiChatId);
    const expectedTitle = expectedTitles[index].normalize('NFKC').trim();
    const actualTitle = chat.title?.normalize('NFKC').trim() ?? '';
    if (actualTitle !== expectedTitle) {
      throw new Error(
        `${plan.name}: Bot API id ${plan.apiChatId} resolves to "${chat.title ?? '(no title)'}", not the expected group "${expectedTitles[index]}". No database rows were written.`,
      );
    }
    if (!chat.isForum) {
      throw new Error(
        `${plan.name}: Telegram group "${actualTitle}" does not have forum topics enabled.`,
      );
    }

    const botMember = await api.getChatMember(apiChatId, bot.id);
    if (!memberCanManageTopics(botMember)) {
      throw new Error(
        `${plan.name}: the bot must be an administrator with Manage Topics permission.`,
      );
    }

    verified.set(plan.apiChatId.toString(), {
      title: chat.title ?? expectedTitles[index],
      isForum: true,
      canManageTopics: true,
    });
    console.log(
      `Verified ${plan.name}: ${actualTitle} (${plan.apiChatId}), forum topics enabled.`,
    );
  }
  return verified;
}

async function applySetup(
  plans: BatchSetup[],
  profileId: string,
  telegramUserId: bigint,
  verifiedChats: Map<string, VerifiedChat>,
) {
  await db.transaction(async (tx) => {
    const [profile] = await tx
      .select({
        id: profiles.id,
        telegramUserId: profiles.telegramUserId,
      })
      .from(profiles)
      .where(eq(profiles.id, profileId))
      .limit(1);
    if (!profile || profile.telegramUserId !== telegramUserId) {
      throw new Error(
        `Profile ${profileId} does not have Telegram user id ${telegramUserId}.`,
      );
    }

    const [initialSlot] = await tx
      .select({ id: catalogSlots.id })
      .from(catalogSlots)
      .where(eq(catalogSlots.sequenceOrder, 1))
      .limit(1);
    if (!initialSlot) {
      throw new Error(
        'The catalog has no slot 1. Import the book catalog before setting up pace groups.',
      );
    }
    const [initialBook] = await tx
      .select({ id: books.id })
      .from(books)
      .where(eq(books.catalogSlotId, initialSlot.id))
      .limit(1);
    if (!initialBook) {
      throw new Error(
        'Catalog slot 1 has no book. Import the book catalog before setting up pace groups.',
      );
    }

    for (const plan of plans) {
      const [existingBatch] = await tx
        .select()
        .from(batches)
        .where(sql`lower(btrim(${batches.name})) = lower(btrim(${plan.name}))`)
        .limit(1);

      let batch = existingBatch;
      if (batch) {
        if (batch.telegramTopicSyncMode !== 'manual') {
          throw new Error(
            `${plan.name} already uses managed Telegram topics; switch it to manual mode before mapping exported topics.`,
          );
        }
        if (batch.paceGroupCount !== plan.topics.length) {
          throw new Error(
            `${plan.name} already exists with ${batch.paceGroupCount} planned pace groups; the dump has ${plan.topics.length}.`,
          );
        }
        if (batch.maxMembers !== plan.maxMembers) {
          throw new Error(
            `${plan.name} already exists with maxMembers=${batch.maxMembers}; this setup expects ${plan.maxMembers}. Update it before rerunning setup.`,
          );
        }
      } else {
        [batch] = await tx
          .insert(batches)
          .values({
            name: plan.name,
            maxMembers: plan.maxMembers,
            paceGroupCount: plan.topics.length,
            registrationOpen: false,
            autoApprove: true,
            startDate: null,
            readingDays: [1, 2, 3, 4, 5, 6],
            attendanceDay: 0,
            attendanceTime: '20:00',
            telegramTopicSyncMode: 'manual',
            createdBy: profileId,
          })
          .returning();
      }

      if (!batch) throw new Error(`Could not create batch "${plan.name}".`);

      await tx
        .insert(batchAdmins)
        .values({ batchId: batch.id, profileId })
        .onConflictDoNothing();

      const paceGroupIds = new Map<string, string>();
      for (const topic of plan.topics) {
        const [existingGroup] = await tx
          .select()
          .from(paceGroups)
          .where(
            and(
              eq(paceGroups.batchId, batch.id),
              sql`lower(btrim(${paceGroups.name})) = lower(btrim(${topic.paceGroup}))`,
            ),
          )
          .limit(1);

        let groupId: string;
        if (existingGroup) {
          if (
            existingGroup.archived ||
            existingGroup.minPages !== topic.minPages ||
            existingGroup.maxPages !== topic.maxPages
          ) {
            throw new Error(
              `${plan.name} / ${topic.paceGroup} already exists with incompatible pace settings.`,
            );
          }
          groupId = existingGroup.id;
        } else {
          const createdGroup = await createPaceGroupInTransaction(tx, {
            batchId: batch.id,
            name: topic.paceGroup,
            minPages: topic.minPages,
            maxPages: topic.maxPages,
            overridePlannedCount: false,
          });
          groupId = createdGroup.id;
        }
        paceGroupIds.set(topic.paceGroup, groupId);
      }

      const apiChatId = plan.apiChatId;
      const [chatByBatch] = await tx
        .select()
        .from(telegramChats)
        .where(eq(telegramChats.batchId, batch.id))
        .limit(1);
      const [chatById] = await tx
        .select()
        .from(telegramChats)
        .where(eq(telegramChats.chatId, apiChatId))
        .limit(1);
      if (chatById && chatById.batchId !== batch.id) {
        throw new Error(
          `Telegram group ${apiChatId} is already linked to a different batch.`,
        );
      }
      if (chatByBatch && chatByBatch.chatId !== apiChatId) {
        throw new Error(
          `${plan.name} is already linked to a different Telegram group.`,
        );
      }

      const verified = verifiedChats.get(apiChatId.toString());
      if (!verified) {
        throw new Error(`${plan.name} has no verified Telegram group.`);
      }

      let chatId = chatByBatch?.id ?? chatById?.id;
      if (!chatId) {
        const [createdChat] = await tx
          .insert(telegramChats)
          .values({
            chatId: apiChatId,
            batchId: batch.id,
            title: verified.title,
            isForum: verified.isForum,
            canManageTopics: verified.canManageTopics,
            linkedBy: profileId,
          })
          .returning({ id: telegramChats.id });
        chatId = createdChat?.id;
      } else {
        await tx
          .update(telegramChats)
          .set({
            title: verified.title,
            isForum: verified.isForum,
            canManageTopics: verified.canManageTopics,
            status: 'active',
            linkedBy: profileId,
            updatedAt: new Date(),
          })
          .where(eq(telegramChats.id, chatId));
      }
      if (!chatId)
        throw new Error(`${plan.name}: could not link Telegram chat.`);

      for (const topic of plan.topics) {
        const paceGroupId = paceGroupIds.get(topic.paceGroup);
        if (!paceGroupId) {
          throw new Error(`${plan.name}: pace group id was not created.`);
        }

        const [existingThread] = await tx
          .select()
          .from(telegramChatTopics)
          .where(
            and(
              eq(telegramChatTopics.telegramChatId, chatId),
              eq(telegramChatTopics.messageThreadId, topic.messageThreadId),
            ),
          )
          .limit(1);
        const [existingGroupMapping] = await tx
          .select()
          .from(telegramChatTopics)
          .where(eq(telegramChatTopics.paceGroupId, paceGroupId))
          .limit(1);

        if (
          (existingThread &&
            (existingThread.kind !== 'pace_group' ||
              existingThread.paceGroupId !== paceGroupId)) ||
          (existingGroupMapping &&
            (existingGroupMapping.telegramChatId !== chatId ||
              existingGroupMapping.messageThreadId !== topic.messageThreadId))
        ) {
          throw new Error(
            `${plan.name} / ${topic.paceGroup}: Telegram topic ${topic.messageThreadId} is already mapped elsewhere.`,
          );
        }

        if (existingThread) {
          await tx
            .update(telegramChatTopics)
            .set({ name: topic.topicName })
            .where(eq(telegramChatTopics.id, existingThread.id));
        } else {
          await tx.insert(telegramChatTopics).values({
            telegramChatId: chatId,
            messageThreadId: topic.messageThreadId,
            kind: 'pace_group',
            paceGroupId,
            name: topic.topicName,
          });
        }
      }
    }
  });
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'profile-id': { type: 'string' },
      'telegram-user-id': { type: 'string' },
      'max-members': { type: 'string', default: '200' },
      'export-root': { type: 'string', default: 'telegram-import/export' },
      'expected-chat-title': { type: 'string', multiple: true },
      apply: { type: 'boolean', default: false },
    },
  });

  if (
    positionals.length === 0 ||
    !values['profile-id'] ||
    !values['telegram-user-id']
  ) {
    throw new Error(
      'Usage: pnpm telegram:setup-import <dump.json>... --profile-id <uuid> --telegram-user-id <id> [--max-members 200] [--expected-chat-title <title>]... [--apply]',
    );
  }

  const profileId = z.string().uuid().parse(values['profile-id']);
  if (!/^\d+$/.test(values['telegram-user-id'])) {
    throw new Error('--telegram-user-id must be a positive numeric ID.');
  }
  const telegramUserId = BigInt(values['telegram-user-id']);
  if (telegramUserId <= BigInt(0)) {
    throw new Error('--telegram-user-id must be a positive numeric ID.');
  }
  const maxMembers = Number(values['max-members']);
  if (!Number.isSafeInteger(maxMembers) || maxMembers < 1) {
    throw new Error('--max-members must be a positive integer.');
  }

  const exportRoot = path.resolve(values['export-root']);
  const plans = positionals.map((dumpPath) =>
    readBatchSetup(path.resolve(dumpPath), exportRoot, maxMembers),
  );
  const seenBatchNames = new Set<string>();
  const seenChatIds = new Set<string>();
  for (const plan of plans) {
    const nameKey = plan.name.toLocaleLowerCase();
    const chatKey = plan.apiChatId.toString();
    if (seenBatchNames.has(nameKey)) {
      throw new Error(`Batch "${plan.name}" was supplied more than once.`);
    }
    if (seenChatIds.has(chatKey)) {
      throw new Error(
        `Telegram group ${plan.apiChatId} is assigned to more than one batch.`,
      );
    }
    seenBatchNames.add(nameKey);
    seenChatIds.add(chatKey);
  }

  for (const plan of plans) {
    console.log(
      `${plan.name}: max ${plan.maxMembers} members, ${plan.topics.length} pace group(s), "${plan.exportChatTitle}" export id ${plan.exportChatId} -> Bot API id ${plan.apiChatId}`,
    );
    for (const topic of plan.topics) {
      console.log(
        `  ${topic.paceGroup} (${topic.minPages}-${topic.maxPages} pages) -> topic ${topic.messageThreadId}: "${topic.topicName}"`,
      );
    }
  }

  if (!values.apply) {
    console.log(
      '\nDry run only; no database rows or Telegram settings changed. Add --apply after reviewing the group IDs and topic mappings.',
    );
    return;
  }

  const expectedTitles = values['expected-chat-title'] ?? [];
  const verifiedChats = await verifyTelegramGroups(plans, expectedTitles);
  await applySetup(plans, profileId, telegramUserId, verifiedChats);
  console.log(
    '\nSetup complete. Batches, pace groups, Telegram chats and topic mappings are ready; no reading tasks were imported.',
  );
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$client.end();
  });
