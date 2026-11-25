import { describe, it, expect } from 'vitest';
import { RetrievalEngine } from '../src/retrieval/engine.js';
import { buildRetrievalContext, CANONICAL_ABSTENTION } from '../src/retrieval/context.js';
import type { KnowledgeRecord } from '../src/types/knowledge.js';

describe('RetrievalEngine and ContextBuilder', () => {
  const mockRecords: KnowledgeRecord[] = [
    {
      id: 'education-btech',
      source_id: 'education',
      heading_path: 'Education > Academic Timeline',
      title: 'B.S. in CSDA',
      content: 'Ayush Raj is pursuing the B.S. in Computer Science and Data Analytics at IIT Patna (2024-2028).',
      category: 'education',
      visibility: 'public',
      language: 'en',
      content_hash: 'hash1',
      version: 1,
      status: 'active',
      metadata: {},
      tags: ['education', 'csda', 'iit-patna'],
      aliases: [
        { alias: 'Ayush Raj Education', language: 'en' },
        { alias: 'IIT Patna', language: 'en' },
        { alias: 'आईआईटी पटना', language: 'hi' },
      ],
    },
    {
      id: 'identity-secret-phone',
      source_id: 'identity',
      heading_path: 'Identity > Contact Details',
      title: 'Private Phone',
      content: 'Private mobile number: +91-9999999999.',
      category: 'identity',
      visibility: 'private', // Strictly PRIVATE record
      language: 'en',
      content_hash: 'hash2',
      version: 1,
      status: 'active',
      metadata: {},
      tags: ['phone', 'contact'],
      aliases: [{ alias: 'Ayush phone', language: 'en' }],
    },
  ];

  const mockDb = {
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      if (sql.includes('knowledge_tags')) {
        return [
          { record_id: 'education-btech', tag: 'education' },
          { record_id: 'education-btech', tag: 'csda' },
          { record_id: 'education-btech', tag: 'iit-patna' },
        ] as any;
      }
      if (sql.includes('knowledge_aliases')) {
        return [
          { record_id: 'education-btech', alias: 'Ayush Raj Education', language: 'en' },
          { record_id: 'education-btech', alias: 'IIT Patna', language: 'en' },
          { record_id: 'education-btech', alias: 'आईआईटी पटना', language: 'hi' },
        ] as any;
      }
      // Return records filtered by SQL visibility parameters
      const allowsPrivate = params.includes('private') || sql.includes("'private'");
      if (!allowsPrivate) {
        return mockRecords.filter(r => r.visibility === 'public') as any;
      }
      return mockRecords as any;
    },
  };

  it('should retrieve relevant public record with high score', async () => {
    const engine = new RetrievalEngine(mockDb);
    const results = await engine.retrieve({
      query: 'Where does Ayush Raj study?',
      visibility: ['public'],
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].record.id).toBe('education-btech');
    expect(results[0].score).toBeGreaterThan(20);
    expect(results[0].record.content).toContain('IIT Patna');
  });

  it('should NEVER return private records in public queries (Zero Leaks)', async () => {
    const engine = new RetrievalEngine(mockDb);
    const results = await engine.retrieve({
      query: 'What is Ayush phone number?',
      visibility: ['public'],
    });

    // The private record must never be returned
    expect(results.some(r => r.record.visibility === 'private')).toBe(false);
    expect(results.some(r => r.record.id === 'identity-secret-phone')).toBe(false);
  });

  it('should trigger deterministic abstention for personal query without records', () => {
    const context = buildRetrievalContext('What is Ayush Raj shoe size?', []);
    expect(context.shouldAbstain).toBe(true);
    expect(CANONICAL_ABSTENTION).toBe("I do not have that information about Ayush Raj yet.");
  });

  it('should not abstain on general non-personal queries', () => {
    const context = buildRetrievalContext('Explain what a binary search tree is.', []);
    expect(context.shouldAbstain).toBe(false);
  });
});
