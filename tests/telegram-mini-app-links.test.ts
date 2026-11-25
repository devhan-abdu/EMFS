import { describe, expect, it } from 'vitest';

import {
  buildTelegramMiniAppUrl,
  getApplicationPathFromStartParam,
} from '../lib/telegram/mini-app-links';

const BATCH_ID = '3f2b8f0e-6a52-4a7e-9c55-0d1d9f6a1111';

describe('Telegram Mini App links', () => {
  it('creates a Telegram deep link that preserves the selected batch', () => {
    const link = buildTelegramMiniAppUrl(
      'https://t.me/emfsc_bot/app?source=website',
      `apply_${BATCH_ID}`,
    );

    expect(link).not.toBeNull();
    const url = new URL(link!);
    expect(url.searchParams.get('source')).toBe('website');
    expect(url.searchParams.get('startapp')).toBe(`apply_${BATCH_ID}`);
  });

  it('rejects fallback URLs that are not secure Telegram links', () => {
    expect(buildTelegramMiniAppUrl('http://t.me/emfsc_bot/app')).toBeNull();
    expect(buildTelegramMiniAppUrl('https://example.com/mini-app')).toBeNull();
  });

  it('routes only valid apply start parameters to a batch application', () => {
    expect(getApplicationPathFromStartParam(`apply_${BATCH_ID}`)).toBe(
      `/telegram/batches/${BATCH_ID}/apply`,
    );
    expect(getApplicationPathFromStartParam('apply_not-a-uuid')).toBeNull();
    expect(getApplicationPathFromStartParam('other')).toBeNull();
  });
});
