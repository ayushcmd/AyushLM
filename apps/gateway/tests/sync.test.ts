import { describe, it, expect } from 'vitest';
import { planDocumentSync } from '../src/ingestion/sync.js';
import { parseMarkdownDocument } from '../src/ingestion/parser.js';

describe('SyncEngine', () => {
  const sampleMd = `# My Profile

## Education
Ayush studies Computer Science at IIT Patna.
`;

  it('should plan creation for a new document', () => {
    const doc = parseMarkdownDocument(sampleMd, {
      filePath: 'ayush_datasets/edu.md',
      defaultCategory: 'education',
    });

    const plan = planDocumentSync(doc);
    expect(plan.report.action).toBe('created');
    expect(plan.report.records_added).toBe(1);
    expect(plan.sqlStatements.length).toBeGreaterThan(0);
    // Knowledge sources must be inserted first
    expect(plan.sqlStatements[0]).toContain('INSERT INTO knowledge_sources');
    expect(plan.sqlStatements[1]).toContain('INSERT INTO knowledge_records');
  });

  it('should detect unchanged documents and produce zero SQL statements', () => {
    const doc = parseMarkdownDocument(sampleMd, {
      filePath: 'ayush_datasets/edu.md',
      defaultCategory: 'education',
    });

    const snapshot = {
      source: {
        id: doc.source_id,
        file_path: doc.file_path,
        source_type: 'markdown',
        content_hash: doc.whole_content_hash,
        version: 1,
        record_count: 1,
        last_synced_at: new Date().toISOString(),
      },
      records: new Map([
        [doc.records[0].id, {
          id: doc.records[0].id,
          content_hash: doc.records[0].content_hash,
          version: 1,
          status: 'active',
        }],
      ]),
    };

    const plan = planDocumentSync(doc, snapshot);
    expect(plan.report.action).toBe('unchanged');
    expect(plan.report.records_unchanged).toBe(1);
    expect(plan.sqlStatements.length).toBe(0);
  });

  it('should detect updated sections and increment version', () => {
    const updatedMd = `# My Profile

## Education
Ayush studies Computer Science and Data Analytics at IIT Patna in semester V.
`;

    const doc = parseMarkdownDocument(updatedMd, {
      filePath: 'ayush_datasets/edu.md',
      defaultCategory: 'education',
    });

    const oldDoc = parseMarkdownDocument(sampleMd, {
      filePath: 'ayush_datasets/edu.md',
      defaultCategory: 'education',
    });

    const snapshot = {
      source: {
        id: doc.source_id,
        file_path: doc.file_path,
        source_type: 'markdown',
        content_hash: oldDoc.whole_content_hash, // Old hash
        version: 1,
        record_count: 1,
        last_synced_at: new Date().toISOString(),
      },
      records: new Map([
        [doc.records[0].id, {
          id: doc.records[0].id,
          content_hash: oldDoc.records[0].content_hash, // Old hash
          version: 1,
          status: 'active',
        }],
      ]),
    };

    const plan = planDocumentSync(doc, snapshot);
    expect(plan.report.action).toBe('updated');
    expect(plan.report.records_updated).toBe(1);
    expect(plan.sqlStatements.some(s => s.includes('UPDATE knowledge_records') && s.includes('version = 2'))).toBe(true);
  });
});
