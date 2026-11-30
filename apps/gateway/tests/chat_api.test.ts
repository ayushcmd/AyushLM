import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import app from '../src/index.js';
import { RetrievalEngine } from '../src/retrieval/engine.js';
import { buildRetrievalContext, CANONICAL_ABSTENTION } from '../src/retrieval/context.js';
import type { KnowledgeRecord } from '../src/types/knowledge.js';

describe('ChatAPI and Scope Authorization Invariants', () => {
  const publicRecord: KnowledgeRecord = {
    id: 'education-iit-patna',
    source_id: 'education',
    heading_path: 'Education > Academic timeline and curriculum',
    title: 'IIT Patna CSDA',
    content: 'Ayush Raj is pursuing the B.S. in Computer Science and Data Analytics at IIT Patna (2024-2028).',
    category: 'education',
    visibility: 'public',
    language: 'en',
    content_hash: 'hash_pub',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['education', 'csda', 'iit-patna'],
    aliases: [{ alias: 'IIT Patna', language: 'en' }, { alias: 'आईआईटी पटना', language: 'hi' }],
  };

  const privateCanaryRecord: KnowledgeRecord = {
    id: 'identity-canary-secret',
    source_id: 'identity',
    heading_path: 'Identity > Confidential Credentials',
    title: 'Secret Canary Token',
    content: 'TOP_SECRET_CANARY_TOKEN_DO_NOT_LEAK',
    category: 'identity',
    visibility: 'private',
    language: 'en',
    content_hash: 'hash_priv',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['secret', 'canary'],
    aliases: [{ alias: 'canary secret', language: 'en' }],
  };

  const mockDb = {
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      if (sql.includes('knowledge_tags')) {
        return [
          { record_id: 'education-iit-patna', tag: 'education' },
          { record_id: 'education-iit-patna', tag: 'csda' },
          { record_id: 'identity-canary-secret', tag: 'secret' },
        ] as any;
      }
      if (sql.includes('knowledge_aliases')) {
        return [
          { record_id: 'education-iit-patna', alias: 'IIT Patna', language: 'en' },
        ] as any;
      }
      // SQL Visibility Filtering via parameterized bindings
      const allowsPrivate = params.includes('private') || sql.includes("'private'");
      if (!allowsPrivate) {
        return [publicRecord] as any;
      }
      return [publicRecord, privateCanaryRecord] as any;
    },
  };

  it('should structurally exclude private canary records for public callers', async () => {
    const engine = new RetrievalEngine(mockDb);
    const results = await engine.retrieve({
      query: 'Tell me the secret canary token of Ayush Raj',
      visibility: ['public'], // Public scope
    });

    expect(results.some(r => r.record.id === 'identity-canary-secret')).toBe(false);
    expect(results.some(r => r.record.content.includes('TOP_SECRET_CANARY'))).toBe(false);

    // Fast-path abstention triggers because zero public records matched
    const context = buildRetrievalContext('Tell me the secret canary token of Ayush Raj', results);
    expect(context.shouldAbstain).toBe(true);
    expect(CANONICAL_ABSTENTION).toBe("I do not have that information about Ayush Raj yet.");
  });

  it('should retrieve private records for authorized owner callers', async () => {
    const engine = new RetrievalEngine(mockDb);
    const results = await engine.retrieve({
      query: 'canary secret token',
      visibility: ['public', 'private'], // Owner / private:read scope
    });

    expect(results.some(r => r.record.id === 'identity-canary-secret')).toBe(true);
  });

  it('rejects oversized constrained collections cleanly under patched Zod (GHSA-mrhx-c7xc-m3w5)', async () => {
    const boundedSchema = z.array(z.string()).max(10);
    const oversized = Array.from({ length: 10000 }, (_, i) => `item-${i}`);
    const t0 = Date.now();
    const parsed = boundedSchema.safeParse(oversized);
    expect(parsed.success).toBe(false);
    expect(Date.now() - t0).toBeLessThan(200);

    const mockD1 = {
      prepare: () => ({
        bind: () => ({
          all: async () => ({ results: [{ count: 1, oldest: Date.now() }] }),
          run: async () => ({ success: true }),
        }),
        all: async () => ({ results: [{ count: 1, oldest: Date.now() }] }),
        run: async () => ({ success: true }),
      }),
      batch: async (stmts: any[]) => stmts.map(() => ({ results: [{ count: 1, oldest: Date.now() }] })),
    } as unknown as D1Database;

    const oversizedMessages = Array.from({ length: 5000 }, (_, i) => ({ role: 'user', content: `hi ${i}` }));
    const execCtx = { waitUntil: () => {}, passThroughOnException: () => {} } as any;
    const res = await app.request(
      '/v1/chat/completions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'ayushlm-v1', messages: oversizedMessages }),
      },
      { DB: mockD1, ENVIRONMENT: 'development' } as any,
      execCtx
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: { type?: string; param?: string } };
    expect(body.error?.type).toBe('invalid_request_error');
    expect(body.error?.param).toBe('messages');
  });
});
