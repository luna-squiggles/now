import { createHash, timingSafeEqual } from 'node:crypto';
const hash = s => createHash('sha256').update(s).digest();

/** Compares in constant time. Hashing first means lengths don't leak either. */
export function allowed(request, token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  const given = /^Bearer (\S{1,500})$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
  return timingSafeEqual(hash(given), hash(token));
}
