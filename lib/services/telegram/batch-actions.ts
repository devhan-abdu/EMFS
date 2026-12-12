import { db } from '@/db';
import { getTelegramApiPort } from '@/lib/telegram/client';
import { getConnectBlocker } from '@/lib/telegram/readiness';
import {
  disconnect,
  retryPendingLinkCode,
  syncChatInfo,
} from '@/lib/services/telegram/connection';
import { createLinkCode } from '@/lib/services/telegram/link-codes';
import { syncNewBatchTopics } from '@/lib/services/telegram/topic-sync';
import {
  createPaceGroupForDiscoveredTopic,
  mapDiscoveredTopic,
} from '@/lib/services/telegram/topic-discovery';

/** Checks whether a batch is ready to generate a Telegram group link code. */
export async function getBatchConnectBlocker(batchId: string) {
  return getConnectBlocker(db, batchId);
}

/** Creates a Telegram group link code for a batch. */
export async function createBatchLinkCode(
  batchId: string,
  actorProfileId: string,
) {
  return createLinkCode(db, batchId, actorProfileId);
}

/** Re-checks a pending Telegram group link code and syncs managed topics if needed. */
export async function retryBatchTelegramConnection(batchId: string) {
  const api = getTelegramApiPort();
  const result = await retryPendingLinkCode(db, api, batchId);
  const report =
    result.topicSyncMode === 'managed'
      ? await syncNewBatchTopics(db, api, batchId)
      : [];

  return { result, report };
}

/** Refreshes stored Telegram group metadata for a batch. */
export async function refreshBatchTelegramChat(batchId: string) {
  return syncChatInfo(db, getTelegramApiPort(), batchId);
}

/** Disconnects a batch from its Telegram group. */
export async function disconnectBatchTelegramChat(batchId: string) {
  return disconnect(db, getTelegramApiPort(), batchId);
}

/** Maps a discovered Telegram topic to an existing pace group. */
export async function mapBatchDiscoveredTopic(
  input: Parameters<typeof mapDiscoveredTopic>[1],
) {
  return mapDiscoveredTopic(db, input);
}

/** Creates a new pace group and connects it to a discovered Telegram topic. */
export async function createBatchPaceGroupForDiscoveredTopic(
  input: Parameters<typeof createPaceGroupForDiscoveredTopic>[1],
) {
  return createPaceGroupForDiscoveredTopic(db, input);
}
