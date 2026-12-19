import { describe, expect, it } from 'vitest';

import {
  botApiSupergroupIdFromExport,
  singleExportTopic,
} from '../setup-metadata';

describe('Telegram import setup metadata', () => {
  it('converts exported supergroup ids to the Bot API form', () => {
    expect(
      botApiSupergroupIdFromExport('2898120762', 'private_supergroup'),
    ).toBe(BigInt('-1002898120762'));
    expect(
      botApiSupergroupIdFromExport('3615236790', 'private_supergroup'),
    ).toBe(BigInt('-1003615236790'));
  });

  it('rejects ids that are not Telegram supergroups', () => {
    expect(() =>
      botApiSupergroupIdFromExport('6341805523', 'private_user'),
    ).toThrow(/Expected a Telegram supergroup/);
  });

  it('resolves a single exported topic and preserves its root id and title', () => {
    expect(
      singleExportTopic([
        {
          id: 3349,
          type: 'service',
          action: 'topic_created',
          title: '10-15 pages',
        },
      ]),
    ).toEqual({ messageThreadId: 3349, name: '10-15 pages' });
  });

  it('refuses to guess when the export has zero or multiple topics', () => {
    expect(() => singleExportTopic([])).toThrow(/found 0/);
    expect(() =>
      singleExportTopic([
        {
          id: 3349,
          type: 'service',
          action: 'topic_created',
          title: '10-15 pages',
        },
        {
          id: 3350,
          type: 'service',
          action: 'topic_created',
          title: '20-30 pages',
        },
      ]),
    ).toThrow(/found 2/);
  });
});
