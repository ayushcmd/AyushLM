import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export interface CreateKeyOptions {
  name: string;
  scopes?: string[];
  rateLimitRpm?: number;
  expiresInDays?: number;
  environment?: 'live' | 'test';
}

export interface GeneratedKeyResult {
  id: string;
  name: string;
  rawKey: string; // Disclosed ONLY ONCE upon creation!
  prefix: string;
  maskedKey: string;
  scopes: string[];
  rateLimitRpm: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface StoredApiKey {
  id: string;
  name: string;
  key_hash: string;
  prefix: string;
  scopes: string;
  rate_limit_rpm: number;
  request_count: number;
  is_active: number;
  expires_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

export interface VerifiedKeyContext {
  id: string;
  name: string;
  scopes: string[];
  rateLimitRpm: number;
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export class ApiKeyService {
  /**
   * Generates a new cryptographic API key with 256-bit entropy.
   */
  generateKey(options: CreateKeyOptions): GeneratedKeyResult {
    const envTag = options.environment || 'live';
    const keyId = randomBytes(6).toString('hex'); // 12-char unique identifier
    const secret = randomBytes(32).toString('hex'); // 256 bits of cryptographically random entropy

    const prefix = `aylm_${envTag}_${keyId}`;
    const rawKey = `${prefix}_${secret}`;
    const maskedKey = `${prefix}_${'•'.repeat(8)}`;

    const scopes = options.scopes && options.scopes.length > 0
      ? options.scopes
      : ['public:read'];

    const rateLimitRpm = options.rateLimitRpm || 60;

    let expiresAt: string | null = null;
    if (options.expiresInDays && options.expiresInDays > 0) {
      const d = new Date();
      d.setDate(d.getDate() + options.expiresInDays);
      expiresAt = d.toISOString();
    }

    const now = new Date().toISOString();

    return {
      id: prefix,
      name: options.name,
      rawKey,
      prefix,
      maskedKey,
      scopes,
      rateLimitRpm,
      expiresAt,
      createdAt: now,
    };
  }

  /**
   * Verifies an incoming raw API key against stored database record.
   */
  verifyKey(rawKey: string, stored: StoredApiKey): { valid: boolean; reason?: string } {
    if (stored.is_active !== 1) {
      return { valid: false, reason: 'API key has been revoked.' };
    }

    if (stored.expires_at) {
      const expiry = new Date(stored.expires_at).getTime();
      if (Date.now() > expiry) {
        return { valid: false, reason: 'API key has expired.' };
      }
    }

    const computedHash = hashApiKey(rawKey);
    const computedBuf = Buffer.from(computedHash, 'hex');
    const storedBuf = Buffer.from(stored.key_hash, 'hex');

    if (computedBuf.length !== storedBuf.length || !timingSafeEqual(computedBuf, storedBuf)) {
      return { valid: false, reason: 'Invalid API key secret.' };
    }

    return { valid: true };
  }

  /**
   * Extracts prefix identifier for fast indexed database lookup.
   */
  extractPrefix(rawKey: string): string | null {
    if (!rawKey.startsWith('aylm_')) {
      return null;
    }
    const parts = rawKey.split('_');
    // Expected format: aylm_<env>_<keyId>_<secret>
    if (parts.length >= 4) {
      return `${parts[0]}_${parts[1]}_${parts[2]}`;
    }
    return null;
  }
}
