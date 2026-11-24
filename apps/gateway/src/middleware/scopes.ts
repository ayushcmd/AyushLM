import { createMiddleware } from 'hono/factory';
import type { Env } from '../index.js';

/**
 * Enforces that caller possesses a required authorization scope.
 */
export function requireScope(requiredScope: string) {
  return createMiddleware<{ Bindings: Env }>(async (c, next) => {
    const auth = c.get('authContext');
    if (!auth) {
      return c.json({ error: 'Unauthorized', message: 'Missing caller authentication context.' }, 401);
    }

    if (auth.type === 'owner' || auth.scopes.includes(requiredScope) || auth.scopes.includes('admin:write')) {
      return next();
    }

    return c.json({
      error: 'Forbidden',
      message: `Insufficient permissions. Required scope: '${requiredScope}'. Caller possesses: [${auth.scopes.join(', ')}]`,
    }, 403);
  });
}

/**
 * Enforces that caller is the authenticated Owner (Ayush Raj).
 */
export function requireOwner() {
  return createMiddleware<{ Bindings: Env }>(async (c, next) => {
    const auth = c.get('authContext');
    if (!auth || auth.type !== 'owner') {
      return c.json({
        error: 'Unauthorized',
        message: 'Administrative endpoint requires authenticated owner session.',
      }, 401);
    }
    return next();
  });
}
