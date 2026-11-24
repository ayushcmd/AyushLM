import { describe, it, expect } from 'vitest';
import { OwnerAuthService, hashPassword, hashToken, generateSessionToken } from '../src/auth/owner.js';

describe('OwnerAuthService', () => {
  it('should verify valid owner password in production mode', () => {
    const salt = 'test_salt_123';
    const password = 'CorrectOwnerPassword2026!';
    const passwordHash = hashPassword(password, salt);

    const service = new OwnerAuthService({
      ownerUsername: 'ayushcmd',
      ownerPasswordHash: passwordHash,
      ownerPasswordSalt: salt,
      isProduction: true,
    });

    expect(service.verifyCredentials('ayushcmd', password)).toBe(true);
    expect(service.verifyCredentials('ayushcmd', 'WrongPassword')).toBe(false);
    expect(service.verifyCredentials('other_user', password)).toBe(false);
  });

  it('should permit devMasterKey in local development mode only', () => {
    const devService = new OwnerAuthService({
      ownerUsername: 'ayushcmd',
      devMasterKey: 'dev_secret_key',
      isProduction: false,
    });

    expect(devService.verifyCredentials('ayushcmd', 'dev_secret_key')).toBe(true);
    expect(devService.verifyCredentials('ayushcmd', 'wrong')).toBe(false);

    // In production mode, devMasterKey must be strictly rejected
    const prodService = new OwnerAuthService({
      ownerUsername: 'ayushcmd',
      devMasterKey: 'dev_secret_key',
      isProduction: true,
    });

    expect(prodService.verifyCredentials('ayushcmd', 'dev_secret_key')).toBe(false);
  });

  it('should generate high-entropy session tokens and correct cookie headers', () => {
    const service = new OwnerAuthService({ isProduction: true });
    const token = generateSessionToken();

    expect(token).toMatch(/^ayush_sess_[0-9a-f]{64}$/);
    expect(hashToken(token).length).toBe(64);

    const cookie = service.formatSessionCookie(token, 86400);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('Max-Age=86400');
    expect(cookie).toContain(token);

    const logoutCookie = service.formatLogoutCookie();
    expect(logoutCookie).toContain('Max-Age=0');
  });
});
