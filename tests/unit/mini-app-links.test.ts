import { describe, expect, it } from 'vitest';

import {
  buildTelegramMiniAppUrl,
  getApplicationPathFromStartParam,
  getReflectionReminderIdFromStartParam,
} from '@/lib/telegram/mini-app-links';

describe('mini-app-links reflections support', () => {
  const reminderId = '11111111-2222-3333-4444-555555555555';

  it('maps startapp=reflections to /me/reflections', () => {
    expect(getApplicationPathFromStartParam('reflections')).toBe(
      '/me/reflections',
    );
  });

  it('maps startapp=reflections_<uuid> to /me/reflections?reminderId=<uuid>', () => {
    expect(
      getReflectionReminderIdFromStartParam(`reflections_${reminderId}`),
    ).toBe(reminderId);
    expect(getApplicationPathFromStartParam(`reflections_${reminderId}`)).toBe(
      `/me/reflections?reminderId=${reminderId}`,
    );
  });

  it('rejects invalid reflection reminder IDs', () => {
    expect(
      getReflectionReminderIdFromStartParam('reflections_not-a-uuid'),
    ).toBeNull();
    expect(
      getApplicationPathFromStartParam('reflections_not-a-uuid'),
    ).toBeNull();
  });

  it('builds a valid Telegram Mini App URL with startapp param', () => {
    expect(
      buildTelegramMiniAppUrl(
        'https://t.me/my_bot/app',
        `reflections_${reminderId}`,
      ),
    ).toBe(`https://t.me/my_bot/app?startapp=reflections_${reminderId}`);
  });
});
