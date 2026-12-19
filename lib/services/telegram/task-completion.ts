import { and, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  batchDailyTasks,
  paceGroups,
  profiles,
  telegramChatTopics,
  telegramChats,
  telegramTaskDeliveries,
} from '@/db/schema';
import { productDateKey } from '@/lib/curriculum/schedule';
import {
  DailyProgressError,
  recordDailyProgressForProfile,
} from '@/lib/services/daily-progress';

export class TelegramTaskCompletionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TelegramTaskCompletionError';
  }
}

export async function completeTelegramTask(input: {
  taskId: string;
  telegramUserId: number;
  telegramChatId: number;
  messageThreadId: number;
  telegramMessageId: number;
  now?: Date;
}) {
  const [target] = await db
    .select({
      profileId: profiles.id,
      taskId: batchDailyTasks.id,
    })
    .from(profiles)
    .innerJoin(batchDailyTasks, eq(batchDailyTasks.id, input.taskId))
    .innerJoin(paceGroups, eq(paceGroups.id, batchDailyTasks.paceGroupId))
    .innerJoin(
      telegramTaskDeliveries,
      and(
        eq(telegramTaskDeliveries.taskId, batchDailyTasks.id),
        eq(telegramTaskDeliveries.status, 'sent'),
        eq(telegramTaskDeliveries.telegramChatId, BigInt(input.telegramChatId)),
        eq(telegramTaskDeliveries.telegramMessageId, input.telegramMessageId),
      ),
    )
    .innerJoin(
      telegramChatTopics,
      and(
        eq(telegramChatTopics.paceGroupId, batchDailyTasks.paceGroupId),
        eq(telegramChatTopics.kind, 'pace_group'),
        eq(telegramChatTopics.messageThreadId, input.messageThreadId),
      ),
    )
    .innerJoin(
      telegramChats,
      and(
        eq(telegramChats.id, telegramChatTopics.telegramChatId),
        eq(telegramChats.batchId, paceGroups.batchId),
        eq(telegramChats.chatId, BigInt(input.telegramChatId)),
        eq(telegramChats.status, 'active'),
      ),
    )
    .where(
      and(
        eq(profiles.telegramUserId, BigInt(input.telegramUserId)),
        eq(batchDailyTasks.publicationStatus, 'published'),
      ),
    );

  if (!target) {
    throw new TelegramTaskCompletionError(
      'This task is not available in this Telegram topic.',
    );
  }

  try {
    return await recordDailyProgressForProfile(target.profileId, {
      taskId: target.taskId,
      status: 'done',
      localDate: productDateKey(input.now ?? new Date()),
    });
  } catch (error) {
    if (error instanceof DailyProgressError) {
      throw new TelegramTaskCompletionError(
        'Only active members of this pace group can mark this task done.',
      );
    }
    throw error;
  }
}
