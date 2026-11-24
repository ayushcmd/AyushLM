import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
import { OwnerAuthService, generateSessionToken, hashToken } from '../auth/owner.js';
import type { Env } from '../index.js';

export const authRouter = new Hono<{ Bindings: Env }>();

// 1. POST /auth/login
authRouter.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const username = body.username || '';
  const password = body.password || '';

  const authService = new OwnerAuthService({
    ownerUsername: 'ayushcmd',
    ownerPasswordHash: c.env.ENVIRONMENT === 'production' ? c.env.OWNER_PASSWORD_HASH : undefined,
    devMasterKey: 'ayush_dev_owner_secret_2026',
    isProduction: c.env.ENVIRONMENT === 'production',
  });

  const isValid = authService.verifyCredentials(username, password);
  if (!isValid) {
    return c.json({ error: 'Unauthorized', message: 'Invalid username or password.' }, 401);
  }

  // Generate 256-bit cryptographically secure session token
  const rawSessionToken = generateSessionToken();
  const sessionHash = hashToken(rawSessionToken);
  const sessionId = randomUUID();

  // 24 hour expiration
  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + 1);
  const expiresAt = expiresDate.toISOString();

  // Store session in D1
  await c.env.DB.prepare(`
    INSERT INTO owner_sessions (id, session_hash, user_id, expires_at, created_at)
    VALUES (?, ?, 'ayushcmd', ?, datetime('now'));
  `).bind(sessionId, sessionHash, expiresAt).run();

  // Set HTTP-Only Cookie
  const cookie = authService.formatSessionCookie(rawSessionToken, 86400);
  c.header('Set-Cookie', cookie);

  return c.json({
    authenticated: true,
    user: {
      username: 'ayushcmd',
      name: 'Ayush Raj',
      role: 'owner',
    },
    session_token: rawSessionToken, // Returned for programmatic/bearer usage
    expires_at: expiresAt,
  });
});

// 2. POST /auth/logout
authRouter.post('/logout', async (c) => {
  const cookieHeader = c.req.header('Cookie') || '';
  const authHeader = c.req.header('Authorization') || '';

  let token: string | null = null;
  const cookieMatch = cookieHeader.match(/ayushlm_session=([^;]+)/);
  if (cookieMatch) {
    token = cookieMatch[1];
  } else if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }

  if (token) {
    const sessionHash = hashToken(token);
    await c.env.DB.prepare(`DELETE FROM owner_sessions WHERE session_hash = ?;`).bind(sessionHash).run();
  }

  const authService = new OwnerAuthService();
  c.header('Set-Cookie', authService.formatLogoutCookie());

  return c.json({
    authenticated: false,
    message: 'Logged out successfully.',
  });
});

// 3. GET /auth/session
authRouter.get('/session', (c) => {
  const auth = c.get('authContext');
  const isOwner = auth?.type === 'owner';

  return c.json({
    authenticated: isOwner,
    user: isOwner ? { username: 'ayushcmd', name: 'Ayush Raj', role: 'owner' } : null,
    caller_type: auth?.type || 'public',
    scopes: auth?.scopes || ['public:read'],
  });
});
