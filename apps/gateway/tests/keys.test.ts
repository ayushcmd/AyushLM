import { describe, it, expect } from 'vitest';
import { ApiKeyService, hashApiKey, type StoredApiKey } from '../src/auth/keys.js';

describe('ApiKeyService', () => {
  const service = new ApiKeyService();

  it('should generate valid cryptographic API keys with 256 bits of entropy', () => {
    const key = service.generateKey({
      name: 'Portfolio Website',
      scopes: ['public:read'],
      rateLimitRpm: 60,
      environment: 'live',
    });

    expect(key.rawKey).toMatch(/^aylm_live_[0-9a-f]{12}_[0-9a-f]{64}$/);
    expect(key.prefix).toMatch(/^aylm_live_[0-9a-f]{12}$/);
    expect(key.maskedKey).toContain('••••••••');
    expect(key.scopes).toEqual(['public:read']);
    expect(key.rateLimitRpm).toBe(60);

    const extracted = service.extractPrefix(key.rawKey);
    expect(extracted).toBe(key.prefix);
  });

  it('should verify valid API keys via constant-time comparison', () => {
    const key = service.generateKey({
      name: 'Test App',
      scopes: ['public:read', 'private:read'],
    });

    const stored: StoredApiKey = {
      id: key.id,
      name: key.name,
      key_hash: hashApiKey(key.rawKey),
      prefix: key.prefix,
      scopes: 'public:read,private:read',
      rate_limit_rpm: 60,
      request_count: 0,
      is_active: 1,
      expires_at: null,
      last_used_at: null,
      created_at: new Date().toISOString(),
    };

    const res = service.verifyKey(key.rawKey, stored);
    expect(res.valid).toBe(true);

    // Tampered key must fail
    const lastChar = key.rawKey.slice(-1);
    const tampered = key.rawKey.slice(0, -1) + (lastChar === 'a' ? 'b' : 'a');
    const failRes = service.verifyKey(tampered, stored);
    expect(failRes.valid).toBe(false);
    expect(failRes.reason).toBe('Invalid API key secret.');
  });

  it('should reject revoked or expired API keys', () => {
    const key = service.generateKey({ name: 'Expired App' });
    const stored: StoredApiKey = {
      id: key.id,
      name: key.name,
      key_hash: hashApiKey(key.rawKey),
      prefix: key.prefix,
      scopes: 'public:read',
      rate_limit_rpm: 60,
      request_count: 0,
      is_active: 0, // Revoked
      expires_at: null,
      last_used_at: null,
      created_at: new Date().toISOString(),
    };

    const revokedRes = service.verifyKey(key.rawKey, stored);
    expect(revokedRes.valid).toBe(false);
    expect(revokedRes.reason).toContain('revoked');

    // Expired
    stored.is_active = 1;
    stored.expires_at = '2020-01-01T00:00:00.000Z'; // Expired in past
    const expiredRes = service.verifyKey(key.rawKey, stored);
    expect(expiredRes.valid).toBe(false);
    expect(expiredRes.reason).toContain('expired');
  });
});
