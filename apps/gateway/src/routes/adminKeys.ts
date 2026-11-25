import { Hono } from 'hono';
import { ApiKeyService, hashApiKey, type StoredApiKey } from '../auth/keys.js';
import { requireOwner } from '../middleware/scopes.js';
import type { Env } from '../index.js';

export const adminKeysRouter = new Hono<{ Bindings: Env }>();

const keyService = new ApiKeyService();

// Enforce Owner Authentication across all API key management endpoints
adminKeysRouter.use('*', requireOwner());

// 1. GET /v1/admin/api-keys (List all keys with masked identifiers)
adminKeysRouter.get('/', async (c) => {
  const rows = await c.env.DB.prepare(`
    SELECT id, name, prefix, scopes, rate_limit_rpm, request_count, is_active, expires_at, last_used_at, created_at
    FROM api_keys
    ORDER BY created_at DESC;
  `).all<StoredApiKey>();

  const keys = (rows.results || []).map(r => ({
    id: r.id,
    name: r.name,
    client_name: r.name,
    prefix: r.prefix,
    key_prefix: r.prefix,
    masked_key: `${r.prefix}_${'•'.repeat(8)}`,
    scopes: r.scopes ? r.scopes.split(',').map(s => s.trim()) : [],
    rate_limit_rpm: r.rate_limit_rpm,
    rate_limit: r.rate_limit_rpm,
    request_count: r.request_count,
    is_active: Boolean(r.is_active),
    expires_at: r.expires_at,
    last_used_at: r.last_used_at,
    created_at: r.created_at,
  }));

  return c.json({
    count: keys.length,
    keys,
    api_keys: keys,
  });
});

// 2. POST /v1/admin/api-keys (Create new API key with 1-time secret disclosure)
adminKeysRouter.post('/', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const name = (body.name || body.client_name)?.trim();

  if (!name) {
    return c.json({ error: 'Missing required field: "name"' }, 400);
  }

  const generated = keyService.generateKey({
    name,
    scopes: body.scopes,
    rateLimitRpm: body.rate_limit_rpm ?? body.rate_limit,
    expiresInDays: body.expires_in_days,
  });

  const keyHash = hashApiKey(generated.rawKey);

  await c.env.DB.prepare(`
    INSERT INTO api_keys (
      id, name, key_hash, prefix, scopes, rate_limit_rpm, request_count, is_active, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, datetime('now'));
  `).bind(
    generated.id,
    generated.name,
    keyHash,
    generated.prefix,
    generated.scopes.join(','),
    generated.rateLimitRpm,
    generated.expiresAt
  ).run();

  return c.json({
    id: generated.id,
    name: generated.name,
    prefix: generated.prefix,
    raw_key: generated.rawKey, // ONE-TIME DISCLOSURE
    masked_key: generated.maskedKey,
    scopes: generated.scopes,
    rate_limit_rpm: generated.rateLimitRpm,
    expires_at: generated.expiresAt,
    created_at: generated.createdAt,
    warning: 'Save this API key secret securely. It will never be displayed again.',
  }, 201);
});

// 3. POST /v1/admin/api-keys/:id/revoke (Revoke an active key)
adminKeysRouter.post('/:id/revoke', async (c) => {
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(`
    UPDATE api_keys SET is_active = 0 WHERE id = ?;
  `).bind(id).run();

  if (res.meta?.changes === 0) {
    return c.json({ error: 'Not Found', message: `API key '${id}' not found.` }, 404);
  }

  return c.json({
    id,
    status: 'revoked',
    message: `API key '${id}' has been permanently revoked.`,
  });
});

// 4. POST /v1/admin/api-keys/:id/rotate (Rotate key with replacement)
adminKeysRouter.post('/:id/rotate', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(`
    SELECT * FROM api_keys WHERE id = ?;
  `).bind(id).first<StoredApiKey>();

  if (!existing) {
    return c.json({ error: 'Not Found', message: `API key '${id}' not found.` }, 404);
  }

  // Generate new replacement key first so revocation + creation execute atomically
  const scopes = existing.scopes ? existing.scopes.split(',').map(s => s.trim()) : ['public:read'];
  const generated = keyService.generateKey({
    name: `${existing.name.replace(/\s+\(Rotated\)$/, '')} (Rotated)`,
    scopes,
    rateLimitRpm: existing.rate_limit_rpm,
  });

  const newHash = hashApiKey(generated.rawKey);
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE api_keys SET is_active = 0 WHERE id = ?;`).bind(id),
    c.env.DB.prepare(`
      INSERT INTO api_keys (
        id, name, key_hash, prefix, scopes, rate_limit_rpm, request_count, is_active, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, datetime('now'));
    `).bind(
      generated.id,
      generated.name,
      newHash,
      generated.prefix,
      generated.scopes.join(','),
      generated.rateLimitRpm,
      generated.expiresAt
    ),
  ]);

  return c.json({
    previous_key_id: id,
    previous_key_status: 'revoked',
    new_raw_key: generated.rawKey,
    new_key: {
      id: generated.id,
      name: generated.name,
      prefix: generated.prefix,
      raw_key: generated.rawKey, // ONE-TIME DISCLOSURE
      masked_key: generated.maskedKey,
      scopes: generated.scopes,
      rate_limit_rpm: generated.rateLimitRpm,
      created_at: generated.createdAt,
    },
    message: 'API key successfully rotated.',
  });
});
