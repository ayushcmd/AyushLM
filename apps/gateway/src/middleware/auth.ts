import { createMiddleware } from 'hono/factory';
import { hashToken, OwnerAuthService } from '../auth/owner.js';
import { ApiKeyService, type StoredApiKey } from '../auth/keys.js';
import type { Env } from '../index.js';

export interface CallerContext {
  type: 'owner' | 'apikey' | 'public';
  id: string;
  name: string;
  scopes: string[];
  rateLimitRpm: number;
}

declare module 'hono' {
  interface ContextVariableMap {
    authContext: CallerContext;
  }
}

const keyService = new ApiKeyService();

const FORCED_PUBLIC_PATHS = new Set([
  '/v1/public/chat/completions',
  '/v1/public/voice/status',
  '/v1/public/voice/ws',
]);

/**
 * Authentication middleware that identifies callers:
 * 1. Public-Only Endpoints (forced anonymous public scope; never inherits owner auth)
 * 2. Owner Session (Cookie `ayushlm_session` or Bearer `ayush_sess_...`)
 * 3. API Key (Bearer `aylm_...`)
 * 4. Public Visitor (Unauthenticated anonymous caller)
 */
export const authMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (FORCED_PUBLIC_PATHS.has(c.req.path)) {
    c.set('authContext', {
      type: 'public',
      id: 'public_visitor',
      name: 'Public Visitor',
      scopes: ['public:read'],
      rateLimitRpm: 20,
    });
    return next();
  }

  const authHeader = c.req.header('Authorization');
  const cookieHeader = c.req.header('Cookie') || '';

  // Extract session token from cookie
  let sessionToken: string | null = null;
  const cookieMatch = cookieHeader.match(/ayushlm_session=([^;]+)/);
  if (cookieMatch) {
    sessionToken = cookieMatch[1];
  }

  // Extract bearer token from Authorization header
  let bearerToken: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    bearerToken = authHeader.slice(7).trim();
  }

  // 1. Check Owner Session
  const candidateSession = sessionToken || (bearerToken?.startsWith('ayush_sess_') ? bearerToken : null);
  if (candidateSession) {
    const sessionHash = hashToken(candidateSession);
    const sessionRow = await c.env.DB.prepare(`
      SELECT id, user_id, expires_at FROM owner_sessions
      WHERE session_hash = ? AND expires_at > datetime('now');
    `).bind(sessionHash).first<{ id: string; user_id: string; expires_at: string }>();

    if (sessionRow) {
      c.set('authContext', {
        type: 'owner',
        id: sessionRow.id,
        name: 'Ayush Raj (Owner)',
        scopes: ['public:read', 'private:read', 'admin:write'],
        rateLimitRpm: 120,
      });
      return next();
    }
  }

  // 2. Check API Key
  if (bearerToken && bearerToken.startsWith('aylm_')) {
    const prefix = keyService.extractPrefix(bearerToken);
    if (prefix) {
      const storedKey = await c.env.DB.prepare(`
        SELECT id, name, key_hash, prefix, scopes, rate_limit_rpm, request_count, is_active, expires_at, last_used_at, created_at
        FROM api_keys
        WHERE prefix = ?;
      `).bind(prefix).first<StoredApiKey>();

      if (storedKey) {
        const verifyRes = keyService.verifyKey(bearerToken, storedKey);
        if (verifyRes.valid) {
          // Increment request count & update last_used_at asynchronously
          c.executionCtx?.waitUntil?.(
            c.env.DB.prepare(`
              UPDATE api_keys
              SET request_count = request_count + 1, last_used_at = datetime('now')
              WHERE id = ?;
            `).bind(storedKey.id).run()
          );

          const scopes = storedKey.scopes ? storedKey.scopes.split(',').map(s => s.trim()) : ['public:read'];
          c.set('authContext', {
            type: 'apikey',
            id: storedKey.id,
            name: storedKey.name,
            scopes,
            rateLimitRpm: storedKey.rate_limit_rpm || 60,
          });
          return next();
        }
      }
    }
  }

  // 3. Default to Public Visitor
  c.set('authContext', {
    type: 'public',
    id: 'public_visitor',
    name: 'Public Visitor',
    scopes: ['public:read'],
    rateLimitRpm: 20, // Strict abuse prevention limit for unauthenticated callers
  });

  return next();
});
