import { describe, it, expect } from 'vitest';
import { parseMarkdownDocument, slugify } from '../src/ingestion/parser.js';

describe('MarkdownParser', () => {
  it('should slugify strings deterministically', () => {
    expect(slugify('Personal Identity and Philosophy')).toBe('personal-identity-and-philosophy');
    expect(slugify('Basic Identity 1.0!')).toBe('basic-identity-10');
    expect(slugify('IIT Patna - CSDA')).toBe('iit-patna-csda');
  });

  it('should parse frontmatter and headings cleanly', () => {
    const sampleMarkdown = `---
id: test-profile
category: identity
---
# Personal Profile

## Basic Identity
- Full Name: Ayush Raj
- College: IIT Patna

### Name History
The name Raj was my original first name.

## Social Identity
I believe in human equality and do not judge by caste.
`;

    const parsed = parseMarkdownDocument(sampleMarkdown, {
      filePath: 'ayush_datasets/test.md',
      defaultCategory: 'identity',
    });

    expect(parsed.source_id).toBe('test-profile');
    expect(parsed.category).toBe('identity');
    expect(parsed.records.length).toBe(3);

    const r0 = parsed.records[0];
    expect(r0.heading_path).toBe('Personal Profile > Basic Identity');
    expect(r0.title).toBe('Basic Identity');
    expect(r0.content).toContain('Full Name: Ayush Raj');
    expect(r0.tags).toContain('identity');
    expect(r0.tags).toContain('iit-patna');

    const r1 = parsed.records[1];
    expect(r1.heading_path).toBe('Personal Profile > Basic Identity > Name History');
    expect(r1.title).toBe('Name History');
    expect(r1.content).toContain('The name Raj was my original first name.');

    const r2 = parsed.records[2];
    expect(r2.heading_path).toBe('Personal Profile > Social Identity');
    expect(r2.tags).toContain('equality');
  });

  it('should preserve markdown tables completely', () => {
    const tableMarkdown = `# Academic Curriculum

## Semester I
July–December 2024 — Completed. Total credits: 19.

| Code | Course | L-T-P-C |
|---|---|---|
| BO CDA 101 | Mathematics - I | 3-1-0-4 |
| BO CDA 103 | Foundations of Computer Science | 3-1-2-5 |
`;

    const parsed = parseMarkdownDocument(tableMarkdown, {
      filePath: 'ayush_datasets/education.md',
      defaultCategory: 'education',
    });

    expect(parsed.records.length).toBe(1);
    expect(parsed.records[0].content).toContain('| BO CDA 101 | Mathematics - I | 3-1-0-4 |');
    expect(parsed.records[0].content).toContain('| BO CDA 103 | Foundations of Computer Science | 3-1-2-5 |');
  });
});
