import { createHash, randomBytes, pbkdf2Sync, timingSafeEqual } from 'node:crypto';

export interface OwnerSession {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface AuthConfig {
  ownerUsername: string;
  ownerPasswordHash?: string; // Supports raw 128-hex digest OR "salt:hash" composite format
  ownerPasswordSalt?: string;
  devMasterKey?: string;
  isProduction: boolean;
  pbkdf2Iterations?: number;
}

/**
 * Default PBKDF2 work factor (100,000 iterations HMAC-SHA-512).
 * Balances password cracking resistance against Cloudflare Workers edge CPU limits
 * and WebCrypto workerd 100k ceiling.
 */
export const DEFAULT_PBKDF2_ITERATIONS = 100000;

export function hashPassword(
  password: string,
  salt: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): string {
  return pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');
}

export function createSaltedPasswordRecord(password: string, iterations = DEFAULT_PBKDF2_ITERATIONS): string {
  const salt = randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt, iterations);
  return `${salt}:${hash}`;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function generateSessionToken(): string {
  return `ayush_sess_${randomBytes(32).toString('hex')}`;
}

/**
 * Constant-time string comparison via fixed-length SHA-256 digests
 * so neither content nor length differences leak via timing channels.
 */
export function constantTimeEqualStrings(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a, 'utf8').digest();
  const digestB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}

export class OwnerAuthService {
  private config: AuthConfig;

  constructor(config?: Partial<AuthConfig>) {
    this.config = {
      ownerUsername: config?.ownerUsername || 'ayushcmd',
      ownerPasswordHash: config?.ownerPasswordHash,
      ownerPasswordSalt: config?.ownerPasswordSalt,
      devMasterKey: config?.devMasterKey || 'ayush_dev_owner_secret_2026',
      isProduction: config?.isProduction ?? false,
      pbkdf2Iterations: config?.pbkdf2Iterations ?? DEFAULT_PBKDF2_ITERATIONS,
    };
  }

  /**
   * Verifies owner credentials against configured PBKDF2 hash or local dev secret.
   * Uses constant-time comparison across all paths and fails closed in production if unconfigured.
   */
  verifyCredentials(username: string, passwordAttempt: string): boolean {
    if (!username || !passwordAttempt) {
      return false;
    }

    if (!constantTimeEqualStrings(username.toLowerCase(), this.config.ownerUsername.toLowerCase())) {
      return false;
    }

    // In production (or whenever hash is configured), require PBKDF2 digest match
    if (this.config.ownerPasswordHash) {
      let salt = this.config.ownerPasswordSalt || 'ayushlm_salt_2026';
      let targetHash = this.config.ownerPasswordHash;

      // Support combined "salt:hash" storage format cleanly
      if (this.config.ownerPasswordHash.includes(':')) {
        const parts = this.config.ownerPasswordHash.split(':');
        if (parts.length === 2 && parts[0] && parts[1]) {
          salt = parts[0];
          targetHash = parts[1];
        }
      }

      const attemptHash = hashPassword(passwordAttempt, salt, this.config.pbkdf2Iterations);
      try {
        const attemptBuf = Buffer.from(attemptHash, 'hex');
        const targetBuf = Buffer.from(targetHash, 'hex');
        return attemptBuf.length > 0 && attemptBuf.length === targetBuf.length && timingSafeEqual(attemptBuf, targetBuf);
      } catch {
        return false;
      }
    }

    // Fail closed in production if OWNER_PASSWORD_HASH is missing
    if (this.config.isProduction) {
      return false;
    }

    // Local dev key verified via constant-time digest comparison
    if (this.config.devMasterKey) {
      return constantTimeEqualStrings(passwordAttempt, this.config.devMasterKey);
    }

    return false;
  }

  /**
   * Formats a secure HTTP-Only cookie string.
   */
  formatSessionCookie(token: string, maxAgeSeconds: number = 86400): string {
    const secureFlag = this.config.isProduction ? '; Secure' : '';
    return `ayushlm_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secureFlag}`;
  }

  /**
   * Formats a cookie clearing string for logout.
   */
  formatLogoutCookie(): string {
    const secureFlag = this.config.isProduction ? '; Secure' : '';
    return `ayushlm_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`;
  }
}
