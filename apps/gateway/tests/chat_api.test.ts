import { describe, it, expect } from 'vitest';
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
});
