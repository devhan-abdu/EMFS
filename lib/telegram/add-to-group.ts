import { BOT_ADMIN_RIGHTS } from './constants';

const DEFAULT_ADMIN_RIGHTS_PARAM = Object.entries(BOT_ADMIN_RIGHTS)
  .filter(([key, enabled]) => enabled && key.startsWith('can_'))
  .map(([key]) => key.replace(/^can_/, ''))
  .join('+');

export function buildAddToGroupLink(botUsername: string, payload: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(payload)) {
    throw new Error('Invalid payload');
  }

  const base = `https://t.me/${botUsername}?startgroup=${payload}`;
  return DEFAULT_ADMIN_RIGHTS_PARAM
    ? `${base}&admin=${DEFAULT_ADMIN_RIGHTS_PARAM}`
    : base;
}
