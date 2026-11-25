import { createMiddleware } from 'hono/factory';
import type { Env } from '../index.js';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function isOriginAllowed(originUrl: string, requestHost: string): boolean {
  try {
    const parsed = new URL(originUrl);
    if (parsed.host === requestHost) {
      return true;
    }
    // Allow explicit Vite local development proxy origins pointing to local gateway
    const localDevHosts = new Set(['localhost:5173', '127.0.0.1:5173', 'localhost:8787', '127.0.0.1:8787']);
    if (localDevHosts.has(parsed.host) && (requestHost.startsWith('127.0.0.1:') || requestHost.startsWith('localhost:'))) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * CSRF protection for cookie-authenticated state-changing endpoints (/v1/admin/*, /auth/logout).
 * Skips programmatic Bearer API key callers (which are immune to ambient cookie CSRF).
 */
export const csrfProtectionMiddleware = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (!MUTATION_METHODS.has(c.req.method.toUpperCase())) {
    return next();
  }

  const cookieHeader = c.req.header('Cookie') || '';
  const authHeader = c.req.header('Authorization') || '';

  // Only validate browser Origin/Sec-Fetch-Site when a session cookie is relied on (not Bearer token)
  const usesSessionCookie = cookieHeader.includes('ayushlm_session=') && !authHeader.startsWith('Bearer ');
  if (!usesSessionCookie) {
    return next();
  }

  const secFetchSite = c.req.header('Sec-Fetch-Site');
  if (secFetchSite && secFetchSite.toLowerCase() === 'cross-site') {
    return c.json(
      {
        error: 'Forbidden',
        code: 'csrf_cross_site_blocked',
        message: 'Cross-site cookie mutation rejected by CSRF protection.',
      },
      403
    );
  }

  const origin = c.req.header('Origin');
  const host = c.req.header('X-Forwarded-Host') || c.req.header('Host') || new URL(c.req.url).host || '';
  if (origin && host && !isOriginAllowed(origin, host)) {
    return c.json(
      {
        error: 'Forbidden',
        code: 'csrf_origin_mismatch',
        message: 'Origin mismatch rejected by CSRF protection.',
      },
      403
    );
  }

  return next();
});
