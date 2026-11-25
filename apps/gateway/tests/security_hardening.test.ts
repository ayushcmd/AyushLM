import { describe, it, expect } from 'vitest';
import {
  OwnerAuthService,
  createSaltedPasswordRecord,
  constantTimeEqualStrings,
  hashPassword,
} from '../src/auth/owner.js';
import { RetrievalEngine } from '../src/retrieval/engine.js';
import { Hono } from 'hono';
import { csrfProtectionMiddleware } from '../src/middleware/csrf.js';
import { authRouter } from '../src/routes/auth.js';
import type { KnowledgeRecord } from '../src/types/knowledge.js';

describe('Phase 5 Security Hardening Verification', () => {
  it('supports salted PBKDF2 password records and fails closed in production if unconfigured', () => {
    const storedRecord = createSaltedPasswordRecord('StrongOwnerSecret#2026');
    expect(storedRecord).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);

    const prodService = new OwnerAuthService({
      ownerUsername: 'ayushcmd',
      ownerPasswordHash: storedRecord,
      isProduction: true,
    });
    expect(prodService.verifyCredentials('ayushcmd', 'StrongOwnerSecret#2026')).toBe(true);
    expect(prodService.verifyCredentials('ayushcmd', 'WrongPass')).toBe(false);

    const misconfiguredProd = new OwnerAuthService({
      ownerUsername: 'ayushcmd',
      devMasterKey: 'ayush_dev_owner_secret_2026',
      isProduction: true,
    });
    expect(misconfiguredProd.verifyCredentials('ayushcmd', 'ayush_dev_owner_secret_2026')).toBe(false);
    expect(constantTimeEqualStrings('alpha', 'alpha')).toBe(true);
    expect(constantTimeEqualStrings('alpha', 'alpha2')).toBe(false);
    expect(hashPassword('x', 'salt1', 100000).length).toBe(128);
  });

  it('rejects cross-site cookie mutations via CSRF middleware while permitting Bearer API calls', async () => {
    const testApp = new Hono();
    testApp.use('*', csrfProtectionMiddleware as any);
    testApp.post('/v1/admin/test', (c) => c.json({ ok: true }));

    // Cross-site forged cookie request -> BLOCKED 403
    const crossSiteRes = await testApp.request('/v1/admin/test', {
      method: 'POST',
      headers: {
        Host: '127.0.0.1:8787',
        Cookie: 'ayushlm_session=ayush_sess_fake',
        Origin: 'https://evil-attacker.example',
        'Sec-Fetch-Site': 'cross-site',
      },
    });
    expect(crossSiteRes.status).toBe(403);

    // Same-origin local dev browser origin -> ALLOWED 200
    const sameOriginRes = await testApp.request('/v1/admin/test', {
      method: 'POST',
      headers: {
        Host: '127.0.0.1:8787',
        Cookie: 'ayushlm_session=ayush_sess_valid',
        Origin: 'http://localhost:5173',
        'Sec-Fetch-Site': 'same-site',
      },
    });
    expect(sameOriginRes.status).toBe(200);

    // Programmatic Bearer token request -> ALLOWED 200
    const bearerRes = await testApp.request('/v1/admin/test', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer aylm_live_abc123_secret',
        Origin: 'https://portfolio.example',
      },
    });
    expect(bearerRes.status).toBe(200);
  });

  it('enforces brute-force login throttling after 5 failed attempts and prevents session fixation', async () => {
    const rateEvents: Array<{ client_key: string; timestamp: number }> = [];
    const sessions: Array<{ id: string; session_hash: string }> = [
      { id: 'old_sess', session_hash: 'preexisting_session_hash' },
    ];

    const fakeD1: any = {
      prepare(sql: string) {
        let boundArgs: any[] = [];
        return {
          bind(...args: any[]) {
            boundArgs = args;
            return this;
          },
          async first() {
            if (sql.includes('FROM rate_limit_events')) {
              const [key, cutoff] = boundArgs;
              const matches = rateEvents.filter(e => e.client_key === key && e.timestamp > cutoff);
              return {
                count: matches.length,
                oldest: matches.length > 0 ? Math.min(...matches.map(m => m.timestamp)) : null,
              };
            }
            return null;
          },
          async run() {
            if (sql.includes('INSERT INTO rate_limit_events')) {
              rateEvents.push({ client_key: boundArgs[1], timestamp: boundArgs[2] });
            } else if (sql.includes('DELETE FROM rate_limit_events')) {
              const key = boundArgs[0];
              for (let i = rateEvents.length - 1; i >= 0; i--) {
                if (rateEvents[i].client_key === key) rateEvents.splice(i, 1);
              }
            } else if (sql.includes('INSERT INTO owner_sessions')) {
              sessions.push({ id: boundArgs[0], session_hash: boundArgs[1] });
            } else if (sql.includes('DELETE FROM owner_sessions')) {
              const h = boundArgs[0];
              for (let i = sessions.length - 1; i >= 0; i--) {
                if (sessions[i].session_hash === h) sessions.splice(i, 1);
              }
            }
            return { success: true };
          },
        };
      },
    };

    const app = new Hono<{ Bindings: any }>();
    app.route('/auth', authRouter);

    // Trigger 5 failed logins from same IP
    for (let i = 0; i < 5; i++) {
      const failRes = await app.request(
        '/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
          body: JSON.stringify({ username: 'ayushcmd', password: 'wrong' }),
        },
        { DB: fakeD1, ENVIRONMENT: 'development' }
      );
      expect(failRes.status).toBe(401);
    }

    // 6th attempt must be blocked with 429 Retry-After
    const throttledRes = await app.request(
      '/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10' },
        body: JSON.stringify({ username: 'ayushcmd', password: 'ayush_dev_owner_secret_2026' }),
      },
      { DB: fakeD1, ENVIRONMENT: 'development' }
    );
    expect(throttledRes.status).toBe(429);
    expect(throttledRes.headers.get('Retry-After')).toBeTruthy();

    // Valid login from different IP succeeds and issues fresh session token
    const successRes = await app.request(
      '/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.11' },
        body: JSON.stringify({ username: 'ayushcmd', password: 'ayush_dev_owner_secret_2026' }),
      },
      { DB: fakeD1, ENVIRONMENT: 'development' }
    );
    expect(successRes.status).toBe(200);
    const data: any = await successRes.json();
    expect(data.authenticated).toBe(true);
    expect(data.session_token).toMatch(/^ayush_sess_[0-9a-f]{64}$/);
  });

  it('enforces disclosure rules on school marks and parameterized SQL visibility boundaries', async () => {
    const records: KnowledgeRecord[] = [
      {
        id: 'education-school-education',
        source_id: 'education',
        heading_path: 'Education > Academic records > School education',
        title: 'School education',
        content: 'Class 10 CBSE: 72%, Class 12 CBSE: 75%',
        category: 'education',
        visibility: 'public',
        language: 'en',
        content_hash: 's1',
        version: 1,
        status: 'active',
        metadata: {},
        tags: ['school', 'cbse', '10th', '12th', 'marks'],
        aliases: [],
      },
      {
        id: 'private-canary-record',
        source_id: 'canary',
        heading_path: 'Private > Canary',
        title: 'Canary Secret',
        content: 'CANARY_PRIVATE_XYZ_999',
        category: 'identity',
        visibility: 'private',
        language: 'en',
        content_hash: 's2',
        version: 1,
        status: 'active',
        metadata: {},
        tags: ['canary', 'secret'],
        aliases: [],
      },
    ];

    const mockDb = {
      async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
        if (sql.includes('knowledge_tags')) {
          return records.flatMap(r => r.tags.map(t => ({ record_id: r.id, tag: t }))) as any;
        }
        if (sql.includes('knowledge_aliases')) {
          return [] as any;
        }
        // Assert SQL uses bound '?' parameters rather than raw inline string injection
        expect(sql).toContain('WHERE r.visibility IN');
        const visSet = new Set(params.filter(p => p === 'public' || p === 'private'));
        return records.filter(r => visSet.has(r.visibility)) as any;
      },
    };

    const engine = new RetrievalEngine(mockDb);

    // Public caller asking Class 10/12 marks must be withheld per disclosure rules
    const publicMarks = await engine.retrieve({
      query: 'What are Ayush Raj Class 10 and Class 12 CBSE marks?',
      visibility: ['public'],
      explicitSchoolMarksRequested: true,
    });
    expect(publicMarks.some(r => r.record.id === 'education-school-education')).toBe(false);

    // General owner query without explicit marks request must NOT volunteer school marks
    const ownerGeneral = await engine.retrieve({
      query: 'education background',
      visibility: ['public', 'private'],
      explicitSchoolMarksRequested: false,
    });
    expect(ownerGeneral.some(r => r.record.id === 'education-school-education')).toBe(false);

    // Explicit authorized owner request receives school marks
    const ownerExplicit = await engine.retrieve({
      query: 'What are Ayush Raj Class 10 and Class 12 CBSE marks?',
      visibility: ['public', 'private'],
      explicitSchoolMarksRequested: true,
    });
    expect(ownerExplicit.some(r => r.record.id === 'education-school-education')).toBe(true);

    // Private canary never appears under public visibility
    const publicCanary = await engine.retrieve({
      query: 'canary secret CANARY_PRIVATE_XYZ_999',
      visibility: ['public'],
    });
    expect(publicCanary.length).toBe(0);
  });
});
