import { createMiddleware } from 'hono/factory';
import { randomUUID } from 'node:crypto';
import type { Env } from '../index.js';

/**
 * Non-sensitive operational audit telemetry middleware.
 * Records endpoint, status code, and latency into D1 `request_logs`.
 * Strictly excludes raw user prompts, completions, personal facts, and secrets.
 */
export const telemetryMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  const startTime = Date.now();
  await next();
  const latencyMs = Date.now() - startTime;

  const auth = c.get('authContext');
  const keyId = auth?.id || 'anonymous';
  const endpoint = c.req.path;
  const statusCode = c.res.status;

  // Asynchronously record non-sensitive metrics
  c.executionCtx?.waitUntil?.(
    c.env.DB.prepare(`
      INSERT INTO request_logs (id, key_id, endpoint, status_code, latency_ms, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'));
    `).bind(randomUUID(), keyId, endpoint, statusCode, latencyMs).run()
  );
});
