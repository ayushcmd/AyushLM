import { createMiddleware } from 'hono/factory';
import { randomUUID } from 'node:crypto';
import type { Env } from '../index.js';

/**
 * Non-sensitive operational audit telemetry middleware.
 * Records endpoint, status code, and latency into D1 `request_logs`.
 * Strictly excludes raw user prompts, completions, personal facts, and secrets.
 *
 * NOTE: `request_logs` table enforces FOREIGN KEY (key_id) REFERENCES api_keys(id).
 * Therefore, only requests originating from authenticated API keys are recorded into `request_logs`
 * to preserve database referential integrity.
 */
export const telemetryMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  const startTime = Date.now();
  await next();
  const latencyMs = Date.now() - startTime;

  const auth = c.get('authContext');

  if (auth && auth.type === 'apikey' && auth.id) {
    const endpoint = c.req.path;
    const statusCode = c.res.status;

    try {
      c.executionCtx?.waitUntil?.(
        c.env.DB.prepare(`
          INSERT INTO request_logs (id, key_id, endpoint, status_code, latency_ms, created_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'));
        `).bind(randomUUID(), auth.id, endpoint, statusCode, latencyMs).run().catch(() => {})
      );
    } catch {
      // Background telemetry logging must never fail or block the request
    }
  }
});

