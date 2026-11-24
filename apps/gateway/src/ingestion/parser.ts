import { createHash } from 'node:crypto';
import type { KnowledgeRecord } from '../types/knowledge.js';

export interface ParsedDocument {
  source_id: string;
  file_path: string;
  title: string;
  category: string;
  whole_content_hash: string;
  frontmatter: Record<string, string>;
  records: KnowledgeRecord[];
}

export interface ParseOptions {
  filePath: string;
  defaultCategory?: string;
  defaultVisibility?: 'public' | 'private';
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * Extracts YAML frontmatter if present at the top of the file.
 */
function extractFrontmatter(content: string): { frontmatter: Record<string, string>; body: string } {
  const frontmatter: Record<string, string> = {};
  const trimmed = content.trim();

  if (!trimmed.startsWith('---')) {
    return { frontmatter, body: content };
  }

  const endIdx = trimmed.indexOf('---', 3);
  if (endIdx === -1) {
    return { frontmatter, body: content };
  }

  const yamlLines = trimmed.slice(3, endIdx).split('\n');
  for (const line of yamlLines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx !== -1) {
      const key = line.slice(0, colonIdx).trim();
      const val = line.slice(colonIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (key) {
        frontmatter[key] = val;
      }
    }
  }

  const body = trimmed.slice(endIdx + 3).trim();
  return { frontmatter, body };
}

/**
 * Extracts natural keywords and tags from heading path and content.
 */
function extractTags(headingPath: string, content: string, category: string): string[] {
  const tagSet = new Set<string>();
  tagSet.add(category.toLowerCase());

  // Heading tokens
  const headingTokens = headingPath
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2 && !['and', 'the', 'for', 'with', 'from'].includes(t));

  for (const t of headingTokens) {
    tagSet.add(t);
  }

  // Key domain entities detection
  const textToScan = `${headingPath} ${content}`.toLowerCase();
  const knownEntities: [string, string][] = [
    ['iit patna', 'iit-patna'],
    ['iitp', 'iit-patna'],
    ['csda', 'csda'],
    ['computer science', 'computer-science'],
    ['data analytics', 'data-analytics'],
    ['authbridge', 'authbridge'],
    ['commoditychain', 'commoditychain'],
    ['dollar hegemony', 'dollar-hegemony'],
    ['cargovision', 'cargovision'],
    ['open workers', 'open-workers'],
    ['batman', 'batman'],
    ['ghazal', 'ghazal'],
    ['ghazals', 'ghazal'],
    ['jagjit singh', 'jagjit-singh'],
    ['ghulam ali', 'ghulam-ali'],
    ['atif aslam', 'atif-aslam'],
    ['mohit chauhan', 'mohit-chauhan'],
    ['javed ali', 'javed-ali'],
    ['python', 'python'],
    ['typescript', 'typescript'],
    ['fastapi', 'fastapi'],
    ['next.js', 'nextjs'],
    ['react', 'react'],
    ['ambivert', 'ambivert'],
    ['equality', 'equality'],
    ['caste', 'equality'],
    ['philosophy', 'philosophy'],
    ['semester', 'semester'],
  ];

  for (const [phrase, tag] of knownEntities) {
    if (textToScan.includes(phrase)) {
      tagSet.add(tag);
    }
  }

  return Array.from(tagSet);
}

/**
 * Generates multilingual and phonetic aliases for query matching.
 */
function extractAliases(recordId: string, headingPath: string, content: string): Array<{ alias: string; language: string }> {
  const aliases: Array<{ alias: string; language: string }> = [
    { alias: 'Ayush Raj', language: 'en' },
    { alias: 'Raj', language: 'en' },
    { alias: 'Ayush', language: 'en' },
    { alias: 'आयुष राज', language: 'hi' },
    { alias: 'आयुष', language: 'hi' },
    { alias: 'राज', language: 'hi' },
  ];

  const lowerPath = headingPath.toLowerCase();
  const lowerContent = content.toLowerCase();

  if (lowerPath.includes('identity') || lowerPath.includes('name')) {
    aliases.push(
      { alias: 'Ayush Raj Identity', language: 'en' },
      { alias: 'Ayush Raj Name', language: 'en' },
      { alias: 'Who is Ayush Raj', language: 'en' },
      { alias: 'Ayush kaun hai', language: 'hi-Latn' },
      { alias: 'आयुष कौन है', language: 'hi' },
      { alias: 'Ayush ka naam', language: 'hi-Latn' }
    );
  }

  if (lowerPath.includes('education') || lowerPath.includes('academic') || lowerPath.includes('semester')) {
    aliases.push(
      { alias: 'Ayush Raj Education', language: 'en' },
      { alias: 'IIT Patna', language: 'en' },
      { alias: 'IITP', language: 'en' },
      { alias: 'आईआईटी पटना', language: 'hi' },
      { alias: 'Ayush IIT Patna', language: 'hi-Latn' },
      { alias: 'Ayush padhai', language: 'hi-Latn' },
      { alias: 'Ayush college', language: 'hi-Latn' },
      { alias: 'Ayush degree', language: 'en' }
    );
  }

  if (lowerPath.includes('music') || lowerPath.includes('singers') || lowerPath.includes('ghazal')) {
    aliases.push(
      { alias: 'Ayush Raj Music', language: 'en' },
      { alias: 'Ayush favourite singers', language: 'en' },
      { alias: 'Ayush gaane', language: 'hi-Latn' },
      { alias: 'Ayush pasandida gaayak', language: 'hi-Latn' },
      { alias: 'पसंदीदा गायक', language: 'hi' },
      { alias: 'ग़ज़ल', language: 'hi' }
    );
  }

  if (lowerPath.includes('project') || lowerPath.includes('technical') || lowerPath.includes('skills')) {
    aliases.push(
      { alias: 'Ayush Raj Projects', language: 'en' },
      { alias: 'Ayush Tech Stack', language: 'en' },
      { alias: 'Ayush coding', language: 'hi-Latn' },
      { alias: 'Ayush projects', language: 'en' }
    );
  }

  if (lowerPath.includes('lifestyle') || lowerPath.includes('spending') || lowerPath.includes('financial')) {
    aliases.push(
      { alias: 'Ayush Raj Lifestyle', language: 'en' },
      { alias: 'Ayush financial philosophy', language: 'en' },
      { alias: 'Ayush superhero', language: 'en' },
      { alias: 'Batman', language: 'en' }
    );
  }

  // Deduplicate aliases by alias string
  const seen = new Set<string>();
  return aliases.filter(a => {
    const key = a.alias.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Parses a Markdown document into heading-aware semantic chunks.
 */
export function parseMarkdownDocument(rawContent: string, options: ParseOptions): ParsedDocument {
  const wholeContentHash = sha256(rawContent);
  const { frontmatter, body } = extractFrontmatter(rawContent);

  const category = frontmatter.category || options.defaultCategory || 'general';
  const sourceId = frontmatter.id || slugify(options.filePath.replace(/^.*[\\/]/, '').replace(/\.md$/i, ''));

  const lines = body.split(/\r?\n/);

  let docH1 = '';
  let currentH2 = '';
  let currentH3 = '';
  let currentContentLines: string[] = [];
  const records: KnowledgeRecord[] = [];
  const slugCounts = new Map<string, number>();

  function flushCurrentSection() {
    const text = currentContentLines.join('\n').trim();
    if (!text) {
      currentContentLines = [];
      return;
    }

    const h1Title = docH1 || 'Overview';
    const h2Title = currentH2;
    const h3Title = currentH3;

    let headingPath = h1Title;
    let title = h1Title;

    if (h2Title && h3Title) {
      headingPath = `${h1Title} > ${h2Title} > ${h3Title}`;
      title = h3Title;
    } else if (h2Title) {
      headingPath = `${h1Title} > ${h2Title}`;
      title = h2Title;
    }

    // Clean title (remove leading numbers like "1. ", "2. ")
    const cleanTitle = title.replace(/^\d+[\.\)]\s*/, '').trim();

    // Unique slug generation
    let baseSlug = `${category}-${slugify(cleanTitle)}`;
    if (baseSlug.length > 50) {
      baseSlug = baseSlug.slice(0, 50).replace(/-$/, '');
    }

    const count = (slugCounts.get(baseSlug) || 0) + 1;
    slugCounts.set(baseSlug, count);
    const id = count === 1 ? baseSlug : `${baseSlug}-${count}`;

    const chunkHash = sha256(text);
    const wordCount = text.split(/\s+/).length;
    const estimatedTokens = Math.round(wordCount * 1.3);

    const tags = extractTags(headingPath, text, category);
    const aliases = extractAliases(id, headingPath, text);

    const record: KnowledgeRecord = {
      id,
      source_id: sourceId,
      heading_path: headingPath,
      title: cleanTitle,
      content: text,
      category,
      visibility: options.defaultVisibility || 'public',
      language: 'en',
      content_hash: chunkHash,
      version: 1,
      status: 'active',
      metadata: {
        word_count: wordCount,
        estimated_tokens: estimatedTokens,
        source_file: options.filePath,
      },
      tags,
      aliases,
    };

    records.push(record);
    currentContentLines = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('# ')) {
      // H1 Document Title
      if (!docH1) {
        docH1 = trimmed.slice(2).trim();
      } else {
        flushCurrentSection();
        docH1 = trimmed.slice(2).trim();
        currentH2 = '';
        currentH3 = '';
      }
    } else if (trimmed.startsWith('## ')) {
      // H2 Section boundary
      flushCurrentSection();
      currentH2 = trimmed.slice(3).trim();
      currentH3 = '';
    } else if (trimmed.startsWith('### ')) {
      // H3 Subsection boundary
      flushCurrentSection();
      currentH3 = trimmed.slice(4).trim();
    } else {
      currentContentLines.push(line);
    }
  }

  // Flush remaining trailing lines
  flushCurrentSection();

  return {
    source_id: sourceId,
    file_path: options.filePath,
    title: docH1 || sourceId,
    category,
    whole_content_hash: wholeContentHash,
    frontmatter,
    records,
  };
}
