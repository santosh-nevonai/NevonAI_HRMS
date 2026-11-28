import 'server-only';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { serverEnv } from '../env';

/** Opaque random token handed to the browser (session cookie, reset link). */
export const newToken = () => randomBytes(32).toString('base64url');

/** Keyed hash stored in the database, so a leaked table can't be replayed without AUTH_SECRET. */
export const hashToken = (token: string) => createHmac('sha256', serverEnv().AUTH_SECRET).update(token).digest('hex');

export function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
