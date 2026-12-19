import { and, asc, eq, inArray, lt, lte, or, sql } from 'drizzle-orm';
import { InlineKeyboard, type Api } from 'grammy';

import { db } from '@/db';
import {
  batchDailyTasks,
  books,
  curriculumSteps,
  paceGroups,
  telegramChatTopics,
  telegramChats,
  telegramTaskDeliveries,
} from '@/db/schema';
import { sanitizeTelegramHtml } from '@/lib/curriculum/sanitize-telegram-html';
import { createTelegramApi } from '@/lib/telegram/client';
const MAX_ATTEMPTS = 8;
const CLAIM_LEASE_MS = 10 * 60 * 1000;

type DeliveryClaim = {
  id: string;
  taskId: string;
  attemptCount: number;
};

async function claimDueDeliveries(
  now: Date,
  limit: number,
  taskId?: string,
): Promise<DeliveryClaim[]> {
  return db.transaction(async (tx) => {
    const claims = await tx
      .select({
        id: telegramTaskDeliveries.id,
        taskId: telegramTaskDeliveries.taskId,
        attemptCount: telegramTaskDeliveries.attemptCount,
      })
      .from(telegramTaskDeliveries)
      .where(
        and(
          lte(telegramTaskDeliveries.scheduledAt, now),
          ...(taskId ? [eq(telegramTaskDeliveries.taskId, taskId)] : []),
          lt(telegramTaskDeliveries.attemptCount, MAX_ATTEMPTS),
          or(
            and(
              inArray(telegramTaskDeliveries.status, ['pending', 'failed']),
              lte(telegramTaskDeliveries.nextAttemptAt, now),
            ),
            and(
              eq(telegramTaskDeliveries.status, 'sending'),
              lte(telegramTaskDeliveries.leaseExpiresAt, now),
            ),
          ),
        ),
      )
      .orderBy(asc(telegramTaskDeliveries.scheduledAt))
      .limit(limit)
      .for('update', { skipLocked: true });

    if (claims.length === 0) return [];

    await tx
      .update(telegramTaskDeliveries)
      .set({
        status: 'sending',
        attemptCount: sql`${telegramTaskDeliveries.attemptCount} + 1`,
        leaseExpiresAt: new Date(now.getTime() + CLAIM_LEASE_MS),
        lastError: null,
        updatedAt: now,
      })
      .where(
        inArray(
          telegramTaskDeliveries.id,
          claims.map((claim) => claim.id),
        ),
      );

    return claims.map((claim) => ({
      ...claim,
      attemptCount: claim.attemptCount + 1,
    }));
  });
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function getDeliveryMessage(taskId: string) {
  const [delivery] = await db
    .select({
      taskId: batchDailyTasks.id,
      publicationStatus: batchDailyTasks.publicationStatus,
      contentOverride: batchDailyTasks.localCaptionOverride,
      imageUrl: sql<string | null>`coalesce(
        batchDailyTasks.localImageOverride,
        curriculumSteps.imageUrl,
      )`,
      stepContent: curriculumSteps.content,
      startPage: curriculumSteps.startPage,
      endPage: curriculumSteps.endPage,
      bookTitle: books.title,
      paceGroupId: paceGroups.id,
      messageThreadId: telegramChatTopics.messageThreadId,
      telegramChatId: telegramChats.chatId,
    })
    .from(batchDailyTasks)
    .innerJoin(paceGroups, eq(paceGroups.id, batchDailyTasks.paceGroupId))
    .innerJoin(
      curriculumSteps,
      eq(curriculumSteps.id, batchDailyTasks.curriculumStepId),
    )
    .innerJoin(books, eq(books.catalogSlotId, curriculumSteps.catalogSlotId))
    .innerJoin(
      telegramChatTopics,
      and(
        eq(telegramChatTopics.paceGroupId, paceGroups.id),
        eq(telegramChatTopics.kind, 'pace_group'),
      ),
    )
    .innerJoin(
      telegramChats,
      and(
        eq(telegramChats.id, telegramChatTopics.telegramChatId),
        eq(telegramChats.batchId, paceGroups.batchId),
        eq(telegramChats.status, 'active'),
      ),
    )
    .where(
      and(
        eq(batchDailyTasks.id, taskId),
        eq(batchDailyTasks.publicationStatus, 'draft'),
      ),
    );

  if (!delivery) {
    throw new Error('Task or active Telegram topic mapping was not found.');
  }
  return delivery;
}

async function markDeliveryFailed(
  claim: DeliveryClaim,
  now: Date,
  error: unknown,
) {
  const message =
    error instanceof Error ? error.message : 'Unknown Telegram delivery error.';
  const retryDelayMinutes = Math.min(60, 2 ** (claim.attemptCount - 1));

  await db
    .update(telegramTaskDeliveries)
    .set({
      status: 'failed',
      nextAttemptAt: new Date(now.getTime() + retryDelayMinutes * 60_000),
      leaseExpiresAt: null,
      lastError: message.slice(0, 1000),
      updatedAt: now,
    })
    .where(
      and(
        eq(telegramTaskDeliveries.id, claim.id),
        eq(telegramTaskDeliveries.status, 'sending'),
      ),
    );
}

async function sendClaim(claim: DeliveryClaim, now: Date, api: Api) {
  const task = await getDeliveryMessage(claim.taskId);
  const body = sanitizeTelegramHtml(task.contentOverride ?? task.stepContent);
  const messageText = `<b>${escapeHtml(task.bookTitle)}</b>\nPages ${task.startPage}-${task.endPage}\n\n${body}`;
  const chatId = Number(task.telegramChatId);
  const replyMarkup = new InlineKeyboard().text(
    'Done',
    `task_done:${claim.taskId}`,
  );
  const options = {
    message_thread_id: task.messageThreadId,
    parse_mode: 'HTML' as const,
    reply_markup: replyMarkup,
  };
  let sentMessageId: number;
  let sentChatId: number;
  if (task.imageUrl && messageText.length <= 1024) {
    const message = await api.sendPhoto(chatId, task.imageUrl, {
      ...options,
      caption: messageText,
    });
    sentMessageId = message.message_id;
    sentChatId = message.chat.id;
  } else {
    if (task.imageUrl) {
      await api.sendPhoto(chatId, task.imageUrl, {
        message_thread_id: task.messageThreadId,
      });
    }
    const message = await api.sendMessage(chatId, messageText, options);
    sentMessageId = message.message_id;
    sentChatId = message.chat.id;
  }

  await db.transaction(async (tx) => {
    const [availableTask] = await tx
      .select({ id: batchDailyTasks.id })
      .from(batchDailyTasks)
      .where(
        and(
          eq(batchDailyTasks.id, claim.taskId),
          eq(batchDailyTasks.publicationStatus, 'draft'),
        ),
      )
      .for('update');
    if (!availableTask) throw new Error('Task was not available to publish.');

    const [claimed] = await tx
      .select({ id: telegramTaskDeliveries.id })
      .from(telegramTaskDeliveries)
      .where(
        and(
          eq(telegramTaskDeliveries.id, claim.id),
          eq(telegramTaskDeliveries.status, 'sending'),
        ),
      )
      .for('update');
    if (!claimed) throw new Error('Delivery claim is no longer active.');

    const [publishedTask] = await tx
      .update(batchDailyTasks)
      .set({
        publicationStatus: 'published',
        publishedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(batchDailyTasks.id, claim.taskId),
          eq(batchDailyTasks.publicationStatus, 'draft'),
        ),
      )
      .returning({ id: batchDailyTasks.id });
    if (!publishedTask) throw new Error('Task was not available to publish.');

    await tx
      .update(telegramTaskDeliveries)
      .set({
        status: 'sent',
        telegramChatId: BigInt(sentChatId),
        telegramMessageId: sentMessageId,
        sentAt: now,
        leaseExpiresAt: null,
        lastError: null,
        updatedAt: now,
      })
      .where(eq(telegramTaskDeliveries.id, claim.id));
  });
}

export async function dispatchDueTelegramTaskDeliveries(
  now = new Date(),
  limit = 25,
  taskId?: string,
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Delivery batch size must be an integer from 1 to 100.');
  }

  const claims = await claimDueDeliveries(now, limit, taskId);
  const failures: { taskId: string; error: string }[] = [];
  let sent = 0;
  const api = claims.length > 0 ? createTelegramApi() : null;

  for (const claim of claims) {
    try {
      if (!api) throw new Error('Telegram API client was not initialized.');
      await sendClaim(claim, now, api);
      sent += 1;
    } catch (error) {
      await markDeliveryFailed(claim, now, error);
      const message =
        error instanceof Error
          ? error.message
          : 'Unknown Telegram delivery error.';
      failures.push({ taskId: claim.taskId, error: message });
    }
  }

  return {
    claimed: claims.length,
    sent,
    failed: failures.length,
    failures,
  };
}
