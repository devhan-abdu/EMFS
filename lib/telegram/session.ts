import 'server-only';
import { SignJWT, jwtVerify } from 'jose';

export const TG_COOKIE = 'tg_session';
export const TG_SESSION_SECONDS = 8 * 60 * 60;
const ISS = 'emfsc';
const AUD = 'tg-miniapp';

function key() {
  const s = process.env.TELEGRAM_SESSION_SECRET;
  if (!s || s.length < 32)
    throw new Error('TELEGRAM_SESSION_SECRET is missing or too short.');
  return new TextEncoder().encode(s);
}

export function signTgSession(profileId: string) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(profileId)
    .setIssuer(ISS)
    .setAudience(AUD)
    .setIssuedAt()
    .setExpirationTime(`${TG_SESSION_SECONDS}s`)
    .sign(key());
}

export async function verifyTgSession(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key(), {
      issuer: ISS,
      audience: AUD,
      algorithms: ['HS256'],
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}
