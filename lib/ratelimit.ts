/**
 * Small in-memory rate limits. They protect the free upstream APIs (SEC EDGAR asks for
 * at most 10 requests a second; Finnhub's free key allows 60 calls a minute) from one
 * visitor hammering the app.
 *
 * On a serverless host each warm instance keeps its own counters, so these are a
 * best-effort guard, not a hard global quota.
 */

type Window = { start: number; count: number };
const buckets = new Map<string, Window>();

/** Fixed-window counter. Returns the seconds to wait when the caller is over the limit, else 0. */
export function overLimit(key: string, limit: number, windowMs: number, now = Date.now()): number {
  if (buckets.size > 5000) {
    for (const [k, w] of buckets) if (now - w.start >= windowMs) buckets.delete(k);
    if (buckets.size > 5000) buckets.clear();
  }
  const w = buckets.get(key);
  if (!w || now - w.start >= windowMs) {
    buckets.set(key, { start: now, count: 1 });
    return 0;
  }
  w.count++;
  return w.count > limit ? Math.ceil((w.start + windowMs - now) / 1000) : 0;
}

/** The visitor's IP as reported by the hosting proxy (Vercel sets x-forwarded-for). */
export function clientKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  const ip = fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  return ip.slice(0, 64);
}

/**
 * Spaces calls out so this instance never sends more than `perSecond` requests a second.
 * Each caller awaits its turn.
 */
export function makeThrottle(perSecond: number) {
  const gap = 1000 / perSecond;
  let next = 0;
  return async function wait() {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gap;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
  };
}
