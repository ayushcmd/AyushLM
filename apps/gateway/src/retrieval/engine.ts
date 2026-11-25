import type { KnowledgeRecord, RetrievalOptions, RetrievalResult } from '../types/knowledge.js';
import { parseQuery, type NormalizedQuery } from './normalizer.js';

export interface DatabaseQuerier {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

export class RetrievalEngine {
  private db: DatabaseQuerier;

  constructor(db: DatabaseQuerier) {
    this.db = db;
  }

  /**
   * Retrieves relevant knowledge records matching the query.
   */
  async retrieve(options: RetrievalOptions): Promise<RetrievalResult[]> {
    const parsed = parseQuery(options.query);
    const visibilityList = options.visibility || ['public'];
    const limit = options.limit || 4;
    const minScore = options.min_score !== undefined ? options.min_score : 5;

    if (parsed.tokens.length === 0 && !parsed.isHindi) {
      return [];
    }

    // Prepare visibility IN clause
    const visPlaceholders = visibilityList.map(v => `'${v}'`).join(', ');

    // 1. Fetch active records under allowed visibility
    let baseSql = `
      SELECT r.id, r.source_id, r.heading_path, r.title, r.content, r.category,
             r.visibility, r.language, r.content_hash, r.version, r.status, r.metadata
      FROM knowledge_records r
      WHERE r.visibility IN (${visPlaceholders}) AND r.status = 'active'
    `;

    if (options.category) {
      baseSql += ` AND r.category = '${options.category}'`;
    }

    const candidateRecords = await this.db.query<KnowledgeRecord>(baseSql);
    if (!candidateRecords || candidateRecords.length === 0) {
      return [];
    }

    // 2. Fetch tags for candidate records
    const recordIds = candidateRecords.map(r => `'${r.id}'`).join(', ');
    const tagsSql = `SELECT record_id, tag FROM knowledge_tags WHERE record_id IN (${recordIds})`;
    const tagsRows = await this.db.query<{ record_id: string; tag: string }>(tagsSql);

    const tagsMap = new Map<string, Set<string>>();
    for (const row of tagsRows) {
      if (!tagsMap.has(row.record_id)) {
        tagsMap.set(row.record_id, new Set());
      }
      tagsMap.get(row.record_id)!.add(row.tag.toLowerCase());
    }

    // 3. Fetch aliases for candidate records
    const aliasesSql = `SELECT record_id, alias, language FROM knowledge_aliases WHERE record_id IN (${recordIds})`;
    const aliasesRows = await this.db.query<{ record_id: string; alias: string; language: string }>(aliasesSql);

    const aliasesMap = new Map<string, Array<{ alias: string; language: string }>>();
    for (const row of aliasesRows) {
      if (!aliasesMap.has(row.record_id)) {
        aliasesMap.set(row.record_id, []);
      }
      aliasesMap.get(row.record_id)!.push(row);
    }

    // Separate subject anchor tokens ("Ayush", "Raj") from specific topical tokens
    const SUBJECT_ANCHORS = new Set(['ayush', 'raj', 'ayushcmd', 'ayushlm', 'him', 'his', 'you', 'your', 'yourself']);
    const topicalTokens = parsed.tokens.filter(t => !SUBJECT_ANCHORS.has(t));

    // 4. Score each candidate record
    const scoredResults: RetrievalResult[] = [];

    for (const record of candidateRecords) {
      let score = 0;
      const reasons: string[] = [];

      const recordTags = tagsMap.get(record.id) || new Set();
      const recordAliases = aliasesMap.get(record.id) || [];
      const lowerTitle = record.title.toLowerCase();
      const lowerHeading = record.heading_path.toLowerCase();
      const lowerContent = record.content.toLowerCase();

      // Check if any topical token matches this record
      const categorySynonyms: Record<string, string[]> = {
        education: ['study', 'studies', 'college', 'degree', 'course', 'courses', 'curriculum', 'semester', 'iit', 'patna'],
        technical: ['project', 'projects', 'tech', 'stack', 'coding', 'internship', 'authbridge', 'python', 'typescript'],
        lifestyle: ['music', 'song', 'songs', 'singer', 'singers', 'ghazal', 'movie', 'batman', 'spending', 'assets', 'liabilities'],
        identity: ['name', 'birth', 'birthday', 'philosophy', 'equality', 'caste', 'personality', 'ambivert'],
      };
      const syns = categorySynonyms[record.category.toLowerCase()] || [];

      const hasTopicalMatch = topicalTokens.length === 0 || topicalTokens.some(t =>
        recordTags.has(t) ||
        lowerTitle.includes(t) ||
        lowerHeading.includes(t) ||
        lowerContent.includes(t) ||
        syns.includes(t)
      );

      // If user asked a topical question and this record has zero topical match, discard it
      if (topicalTokens.length > 0 && !hasTopicalMatch) {
        continue;
      }

      // A. Alias Exact / Substring Matching (Highest Weight)
      for (const aliasItem of recordAliases) {
        const lowerAlias = aliasItem.alias.toLowerCase();
        if (parsed.normalized.includes(lowerAlias) || lowerAlias.includes(parsed.normalized)) {
          score += 45;
          reasons.push(`Alias match: "${aliasItem.alias}" (+45)`);
          break;
        }
        const aliasTokens = lowerAlias.split(/\s+/).filter(t => t.length > 2);
        const overlap = aliasTokens.filter(t => parsed.tokens.includes(t)).length;
        if (overlap >= 2) {
          score += 30;
          reasons.push(`Alias multi-token match: "${aliasItem.alias}" (+30)`);
          break;
        }
      }

      // B. Tag Overlap Matching
      for (const token of parsed.tokens) {
        if (recordTags.has(token)) {
          score += 15;
          reasons.push(`Tag match: "${token}" (+15)`);
        }
      }

      // C. Title & Heading Path Matching (Enforce whole word boundary for short tokens <= 3 chars)
      for (const token of parsed.tokens) {
        const isShort = token.length <= 3;
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matchesTitle = isShort
          ? new RegExp(`\\b${escaped}\\b`, 'i').test(lowerTitle)
          : lowerTitle.includes(token);
        const matchesHeading = isShort
          ? new RegExp(`\\b${escaped}\\b`, 'i').test(lowerHeading)
          : lowerHeading.includes(token);

        if (matchesTitle) {
          score += 20;
          reasons.push(`Title token match: "${token}" (+20)`);
        } else if (matchesHeading) {
          score += 10;
          reasons.push(`Heading token match: "${token}" (+10)`);
        }
      }

      // D. Content Keyword Density Matching
      for (const token of parsed.tokens) {
        if (token.length > 2 && lowerContent.includes(token)) {
          const regex = new RegExp(`\\b${token}\\b`, 'gi');
          const count = (record.content.match(regex) || []).length;
          if (count > 0) {
            const added = Math.min(count * 5, 25);
            score += added;
            reasons.push(`Content keyword "${token}" (${count}x, +${added})`);
          }
        }
      }

      // E. Category Synonyms Synergy
      for (const syn of syns) {
        if (parsed.tokens.includes(syn) || parsed.normalized.includes(syn)) {
          score += 15;
          reasons.push(`Category synergy "${syn}" -> ${record.category} (+15)`);
          break;
        }
      }

      // F. Devanagari Hindi Query Direct Match
      if (parsed.isHindi) {
        for (const aliasItem of recordAliases) {
          if (aliasItem.language === 'hi' && parsed.raw.includes(aliasItem.alias)) {
            score += 50;
            reasons.push(`Hindi alias match: "${aliasItem.alias}" (+50)`);
          }
        }
      }

      // G. Core Identity Boost for Persona Queries ("who is Ayush Raj", "tell me about yourself")
      if (topicalTokens.length === 0 && (record.id === 'identity-basic-identity' || record.id === 'education-education')) {
        score += 40;
        reasons.push(`Core identity overview boost (+40)`);
      }

      // Add populated tags & aliases to record object
      record.tags = Array.from(recordTags);
      record.aliases = recordAliases;

      if (score >= minScore) {
        scoredResults.push({
          record,
          score,
          match_reasons: reasons,
        });
      }
    }

    // Sort descending by score
    scoredResults.sort((a, b) => b.score - a.score);

    return scoredResults.slice(0, limit);
  }
}
