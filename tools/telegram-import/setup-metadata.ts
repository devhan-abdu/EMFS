import { findTopicTitles, type RawMessage } from './parse-export';

export function botApiSupergroupIdFromExport(
  exportChatId: string,
  chatType: string,
): bigint {
  if (!/^\d+$/.test(exportChatId) || BigInt(exportChatId) <= BigInt(0)) {
    throw new Error(`Invalid Telegram Desktop chat id: ${exportChatId}`);
  }
  if (chatType !== 'private_supergroup' && chatType !== 'public_supergroup') {
    throw new Error(
      `Expected a Telegram supergroup export, received "${chatType}".`,
    );
  }
  return BigInt(`-100${exportChatId}`);
}

export function singleExportTopic(messages: RawMessage[]): {
  messageThreadId: number;
  name: string;
} {
  const topics = [...findTopicTitles(messages).entries()];
  if (topics.length !== 1) {
    throw new Error(
      `Expected exactly one topic_created message in this export; found ${topics.length}.`,
    );
  }

  const [messageThreadId, name] = topics[0];
  if (!Number.isSafeInteger(messageThreadId) || messageThreadId <= 0) {
    throw new Error(`Invalid topic root message id: ${messageThreadId}`);
  }
  if (!name.trim()) {
    throw new Error(`Topic ${messageThreadId} has no exported title.`);
  }

  return { messageThreadId, name };
}
