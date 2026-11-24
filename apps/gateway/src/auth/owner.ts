import { createHash, randomBytes, pbkdf2Sync, timingSafeEqual } from 'node:crypto';

export interface OwnerSession {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface AuthConfig {
  ownerUsername: string;
  ownerPasswordHash?: string;
  ownerPasswordSalt?: string;
  devMasterKey?: string;
  isProduction: boolean;
}

/**
 * Computes PBKDF2 password hash using standard Node/Web Crypto primitives.
 */
export function hashPassword(password: string, salt: string): string {
  return pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
}

/**
 * Computes SHA-256 hex digest for opaque token lookup.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Generates a high-entropy session token (256 bits).
 */
export function generateSessionToken(): string {
  return `ayush_sess_${randomBytes(32).toString('hex')}`;
}

export class OwnerAuthService {
  private config: AuthConfig;

  constructor(config?: Partial<AuthConfig>) {
    this.config = {
      ownerUsername: config?.ownerUsername || 'ayushcmd',
      ownerPasswordHash: config?.ownerPasswordHash,
      ownerPasswordSalt: config?.ownerPasswordSalt || 'ayushlm_salt_2026',
      devMasterKey: config?.devMasterKey || 'ayush_dev_owner_secret_2026',
      isProduction: config?.isProduction ?? false,
    };
  }

  /**
   * Verifies owner credentials against configured hash or dev secret.
   */
  verifyCredentials(username: string, passwordAttempt: string): boolean {
    if (username.toLowerCase() !== this.config.ownerUsername.toLowerCase()) {
      return false;
    }

    // In production, require strict PBKDF2 hash match with constant-time comparison
    if (this.config.ownerPasswordHash) {
      const attemptHash = hashPassword(passwordAttempt, this.config.ownerPasswordSalt!);
      try {
        const attemptBuf = Buffer.from(attemptHash, 'hex');
        const targetBuf = Buffer.from(this.config.ownerPasswordHash, 'hex');
        return attemptBuf.length === targetBuf.length && timingSafeEqual(attemptBuf, targetBuf);
      } catch {
        return false;
      }
    }

    // In local development, permit development key only if not in production
    if (!this.config.isProduction && this.config.devMasterKey) {
      return passwordAttempt === this.config.devMasterKey;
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
