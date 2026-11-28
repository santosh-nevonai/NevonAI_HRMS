import 'server-only';
import { tooManyRequests } from '../http';

type Bucket = { hits: number[] };
const buckets = new Map<string, Bucket>();

/**
 * Sliding-window limiter kept in process memory. Good for a single server; move to a shared store
 * (e.g. PostgreSQL or Redis) before running several instances (Phase 4 hardening).
 */
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter(t => now - t < windowMs);
  if (bucket.hits.length >= max) {
    throw tooManyRequests(Math.ceil((windowMs - (now - bucket.hits[0])) / 1000));
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (!b.hits.some(t => now - t < windowMs)) buckets.delete(k);
}
