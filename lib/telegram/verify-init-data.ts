import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const userSchema = z.object({
  id: z.number().int().positive(),
  first_name: z.string(),
  last_name: z.string().optional(),
  username: z.string().optional(),
  allows_write_to_pm: z.boolean().optional(),
  is_bot: z.boolean().optional(),
});
export type TelegramUser = z.infer<typeof userSchema>;

export type TelegramAuthErrorCode =
  'MISSING_HASH' | 'BAD_SIGNATURE' | 'EXPIRED' | 'BAD_USER';

export class TelegramAuthError extends Error {
  constructor(public code: TelegramAuthErrorCode) {
    super(code);
    this.name = 'TelegramAuthError';
  }
}

export const INIT_DATA_MAX_AGE_SECONDS = 24 * 60 * 60;

export function verifyInitData(
  raw: string,
  botToken: string,
  nowMs = Date.now(),
) {
  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash))
    throw new TelegramAuthError('MISSING_HASH');
  params.delete('hash'); // every other field, including `signature`, stays in the string

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret)
    .update(dataCheckString)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) {
    throw new TelegramAuthError('BAD_SIGNATURE');
  }

  const authDate = Number(params.get('auth_date'));
  const ageSeconds = nowMs / 1000 - authDate;
  if (
    !Number.isFinite(authDate) ||
    ageSeconds > INIT_DATA_MAX_AGE_SECONDS ||
    ageSeconds < -60
  ) {
    throw new TelegramAuthError('EXPIRED');
  }

  let user: TelegramUser;
  try {
    user = userSchema.parse(JSON.parse(params.get('user') ?? ''));
  } catch {
    throw new TelegramAuthError('BAD_USER');
  }
  if (user.is_bot) throw new TelegramAuthError('BAD_USER');

  return { user, authDate, startParam: params.get('start_param') };
}
