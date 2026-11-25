import { Hono } from 'hono';
import { createHash, randomUUID } from 'node:crypto';
import { OwnerAuthService, generateSessionToken, hashToken } from '../auth/owner.js';
import type { Env } from '../index.js';

export const authRouter = new Hono<{ Bindings: Env }>();

const LOGIN_FAIL_WINDOW_MS = 5 * 60 * 1000; // 5-minute window
const MAX_LOGIN_FAILURES = 5;

function getClientIpHash(headerIp?: string): string {
  return createHash('sha256').update(headerIp || '127.0.0.1', 'utf8').digest('hex').slice(0, 16);
}

// 1. POST /auth/login (Protected with brute-force throttling & session fixation defense)
authRouter.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const username = body.username || '';
  const password = body.password || '';

  const rawIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1';
  const ipHash = getClientIpHash(rawIp);
  const failKey = `login_fail:${ipHash}`;
  const now = Date.now();
  const cutoff = now - LOGIN_FAIL_WINDOW_MS;

  // Check failed login attempts in current 5-minute window
  const failStats = await c.env.DB.prepare(`
    SELECT count(*) as count, min(timestamp) as oldest
    FROM rate_limit_events
    WHERE client_key = ? AND timestamp > ?;
  `)
    .bind(failKey, cutoff)
    .first<{ count: number; oldest: number | null }>();

  if (failStats && failStats.count >= MAX_LOGIN_FAILURES) {
    const oldest = failStats.oldest || cutoff;
    const retryAfter = Math.max(1, Math.ceil((oldest + LOGIN_FAIL_WINDOW_MS - now) / 1000));
    c.header('Retry-After', String(retryAfter));
    return c.json(
      {
        error: 'Too Many Requests',
        code: 'login_throttled',
        message: `Too many failed login attempts. Try again in ${retryAfter} seconds.`,
        retry_after_seconds: retryAfter,
      },
      429
    );
  }

  const authService = new OwnerAuthService({
    ownerUsername: 'ayushcmd',
    ownerPasswordHash: c.env.ENVIRONMENT === 'production' ? c.env.OWNER_PASSWORD_HASH : undefined,
    ownerPasswordSalt: c.env.OWNER_PASSWORD_SALT,
    devMasterKey: 'ayush_dev_owner_secret_2026',
    isProduction: c.env.ENVIRONMENT === 'production',
  });

  const isValid = authService.verifyCredentials(username, password);
  if (!isValid) {
    await c.env.DB.prepare(`
      INSERT INTO rate_limit_events (id, client_key, timestamp)
      VALUES (?, ?, ?);
    `)
      .bind(randomUUID(), failKey, now)
      .run()
      .catch(() => {});

    return c.json({ error: 'Unauthorized', message: 'Invalid username or password.' }, 401);
  }

  // Clear previous failure records on successful authentication
  await c.env.DB.prepare(`DELETE FROM rate_limit_events WHERE client_key = ?;`).bind(failKey).run().catch(() => {});

  // Session Fixation Prevention: invalidate any pre-existing session attached to this login request
  const existingCookie = (c.req.header('Cookie') || '').match(/ayushlm_session=([^;]+)/)?.[1];
  const existingBearer = c.req.header('Authorization')?.startsWith('Bearer ')
    ? c.req.header('Authorization')!.slice(7).trim()
    : null;
  const oldToken = existingCookie || (existingBearer?.startsWith('ayush_sess_') ? existingBearer : null);
  if (oldToken) {
    await c.env.DB.prepare(`DELETE FROM owner_sessions WHERE session_hash = ?;`)
      .bind(hashToken(oldToken))
      .run()
      .catch(() => {});
  }

  // Generate fresh 256-bit cryptographically secure session token
  const rawSessionToken = generateSessionToken();
  const sessionHash = hashToken(rawSessionToken);
  const sessionId = randomUUID();

  // 24 hour expiration
  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + 1);
  const expiresAt = expiresDate.toISOString();

  await c.env.DB.prepare(`
    INSERT INTO owner_sessions (id, session_hash, user_id, expires_at, created_at)
    VALUES (?, ?, 'ayushcmd', ?, datetime('now'));
  `)
    .bind(sessionId, sessionHash, expiresAt)
    .run();

  const cookie = authService.formatSessionCookie(rawSessionToken, 86400);
  c.header('Set-Cookie', cookie);

  return c.json({
    authenticated: true,
    user: {
      username: 'ayushcmd',
      name: 'Ayush Raj',
      role: 'owner',
    },
    session_token: rawSessionToken,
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

  const authService = new OwnerAuthService({
    isProduction: c.env.ENVIRONMENT === 'production',
  });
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
