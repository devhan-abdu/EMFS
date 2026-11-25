import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  TelegramAuthError,
  verifyInitData,
} from '@/lib/telegram/verify-init-data';
import {
  TG_COOKIE,
  TG_SESSION_SECONDS,
  signTgSession,
} from '@/lib/telegram/session';
import { upsertProfileFromTelegram } from '@/lib/services/telegram/upsert-profile';

const bodySchema = z.object({ initData: z.string().min(1).max(4096) });

export async function POST(req: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken)
    return NextResponse.json(
      { ok: false, code: 'NOT_CONFIGURED' },
      { status: 500 },
    );

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success)
    return NextResponse.json(
      { ok: false, code: 'BAD_REQUEST' },
      { status: 400 },
    );

  try {
    const { user, startParam } = verifyInitData(body.data.initData, botToken);
    const profile = await upsertProfileFromTelegram(user);
    const jwt = await signTgSession(profile.id);

    const res = NextResponse.json({ ok: true, startParam });
    res.headers.append(
      'Set-Cookie',
      `${TG_COOKIE}=${jwt}; Path=/; Max-Age=${TG_SESSION_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
    return res;
  } catch (e) {
    if (e instanceof TelegramAuthError) {
      return NextResponse.json({ ok: false, code: e.code }, { status: 401 });
    }
    console.error('tg auth failed', e);
    return NextResponse.json({ ok: false, code: 'INTERNAL' }, { status: 500 });
  }
}
