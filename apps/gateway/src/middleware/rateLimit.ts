import { createMiddleware } from 'hono/factory';
import { randomUUID, createHash } from 'node:crypto';
import type { Env } from '../index.js';

function hashClientIp(ip: string): string {
  return createHash('sha256').update(ip, 'utf8').digest('hex').slice(0, 16);
}

/**
 * Sliding Window Rate Limiting Middleware.
 * Enforces requests per minute (RPM) limits with D1 atomic timestamp recording.
 */
export const rateLimitMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  const auth = c.get('authContext');
  const now = Date.now();
  const windowMs = 60000; // 1 minute sliding window
  const windowStart = now - windowMs;

  let clientKey: string;
  let rpmLimit: number;

  if (auth && auth.type === 'apikey') {
    clientKey = `key:${auth.id}`;
    rpmLimit = auth.rateLimitRpm;
  } else if (auth && auth.type === 'owner') {
    clientKey = `owner:${auth.id}`;
    rpmLimit = auth.rateLimitRpm;
  } else {
    // Public visitor: hash incoming IP for privacy
    const rawIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1';
    clientKey = `ip:${hashClientIp(rawIp)}`;
    rpmLimit = auth?.rateLimitRpm || 20;
  }

  const eventId = randomUUID();

  // Atomically record event and query active count in the sliding window using a single D1 batch
  const [, statsResult] = await c.env.DB.batch([
    c.env.DB.prepare(`
      INSERT INTO rate_limit_events (id, client_key, timestamp)
      VALUES (?, ?, ?);
    `).bind(eventId, clientKey, now),
    c.env.DB.prepare(`
      SELECT count(*) as count, min(timestamp) as oldest
      FROM rate_limit_events
      WHERE client_key = ? AND timestamp > ?;
    `).bind(clientKey, windowStart),
  ]);

  const stats = (statsResult.results?.[0] as { count: number; oldest: number | null }) || { count: 1, oldest: now };
  const currentCount = stats.count;

  if (currentCount > rpmLimit) {
    const oldest = stats.oldest || windowStart;
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));

    c.header('Retry-After', String(retryAfter));
    c.header('X-RateLimit-Limit', String(rpmLimit));
    c.header('X-RateLimit-Remaining', '0');

    return c.json({
      error: 'Too Many Requests',
      message: `Rate limit of ${rpmLimit} requests per minute exceeded. Please retry after ${retryAfter} seconds.`,
      retry_after_seconds: retryAfter,
    }, 429);
  }

  // Set rate limit headers
  c.header('X-RateLimit-Limit', String(rpmLimit));
  c.header('X-RateLimit-Remaining', String(Math.max(0, rpmLimit - currentCount)));

  // Prune stale rate limit records asynchronously
  c.executionCtx?.waitUntil?.(
    c.env.DB.prepare(`DELETE FROM rate_limit_events WHERE timestamp < ?;`)
      .bind(now - 120000)
      .run()
  );

  return next();
});
