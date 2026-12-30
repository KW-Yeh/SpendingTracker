import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Long-lived credential for the Scriptable widget, which cannot
 * share the browser's session cookie. The token is an HMAC-signed
 * `{ userId, groupId, exp }`, so no DB table is needed; it is only accepted by
 * `/api/aurora/widget/*`, which also re-checks ledger membership.
 * Rotating AUTH_SECRET invalidates every token.
 */
interface WidgetTokenPayload {
  userId: number;
  groupId: number;
  /** May append records. Absent on early tokens, which are read-only. */
  canAdd?: boolean;
  /** Unix seconds */
  exp: number;
}

const TOKEN_TTL_SECONDS = 365 * 24 * 60 * 60;

const sign = (body: string) => {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is not configured');
  // The prefix keeps these signatures from being valid in any other context.
  return createHmac('sha256', secret).update(`widget-v1.${body}`).digest();
};

export const createWidgetToken = (userId: number, groupId: number) => {
  const payload: WidgetTokenPayload = {
    userId,
    groupId,
    canAdd: true,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body).toString('base64url')}`;
};

export const verifyWidgetToken = (token: string): WidgetTokenPayload | null => {
  const [body, signature, ...rest] = token.split('.');
  if (!body || !signature || rest.length > 0) return null;

  const expected = sign(body);
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }

  const payload = JSON.parse(
    Buffer.from(body, 'base64url').toString(),
  ) as WidgetTokenPayload;
  return payload.exp > Date.now() / 1000 ? payload : null;
};
