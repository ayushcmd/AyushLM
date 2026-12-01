import type { KnowledgeRecord, RetrievalOptions, RetrievalResult, Visibility } from '../types/knowledge.js';
import { parseQuery, normalizeText, HUMAN_SUBJECT_ANCHORS } from './normalizer.js';

export interface DatabaseQuerier {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

const META_RULE_RECORD_IDS = new Set([
  'identity-knowledge-limitations',
  'education-disclosure-and-accuracy',
  'education-disclosure-rules',
  'education-outstanding-information',
  'technical-source-and-llm-handling-rules',
  'lifestyle-llm-knowledge-and-response-guidelines',
]);

const CATEGORY_SYNONYMS: Record<string, string[]> = {
  education: [
    'study', 'studies', 'college', 'university', 'institute', 'degree', 'course',
    'courses', 'curriculum', 'semester', 'iit', 'patna', 'iitp', 'csda', 'cpi', 'spi',
    'कॉलेज', 'पढ़ाई', 'शिक्षा', 'आईआईटी', 'विश्वविद्यालय', 'डिग्री',
  ],
  technical: [
    'project', 'projects', 'tech', 'stack', 'coding', 'skills', 'internship', 'intern',
    'authbridge', 'employment', 'experience', 'career', 'work', 'job',
    'python', 'typescript', 'fastapi', 'react', 'nextjs', 'backend', 'frontend', 'ml', 'ai',
    'प्रोजेक्ट', 'प्रोजेक्ट्स', 'कौशल', 'तकनीकी', 'काम', 'योग्यता', 'योग्यताएँ',
  ],
  lifestyle: [
    'music', 'song', 'songs', 'singer', 'singers', 'ghazal', 'ghazals', 'movie', 'movies',
    'batman', 'superhero', 'spending', 'assets', 'liabilities', 'financial', 'food',
    'political', 'politics', 'friends', 'गायक', 'गाना', 'गाने', 'सुपरहीरो', 'संगीत',
  ],
  identity: [
    'name', 'birth', 'birthday', 'dob', 'age', 'philosophy', 'equality', 'caste',
    'personality', 'ambivert', 'karma', 'religion', 'god', 'superstition',
    'जन्म', 'उम्र', 'व्यक्तित्व',
  ],
};

const WEAK_TOPICAL_TOKENS = new Set([
  'personal', 'current', 'own', 'brand', 'type', 'home', 'group', 'number',
  'handle', 'account', 'address', 'id', 'play', 'plays', 'playing', 'played',
  'take', 'took', 'select', 'selected', 'use', 'uses', 'used', 'using',
  'live', 'lives', 'living', 'real', 'best', 'good', 'main', 'major',
  'full', 'high', '2024', '2025', '2026', 'other',
]);

const STRICT_BOUNDARY_TOKENS = new Set(['bank', 'gaming', 'account']);

const UNGROUNDED_MARKER_TOKENS = new Set([
  'mother', 'maiden', 'father', 'brother', 'sister', 'spouse', 'wife', 'husband',
  'vacation', 'holiday', 'travel', 'hotel', 'passport', 'aadhaar', 'salary',
  'blood', 'tennis', 'laptop', 'gaming', 'whatsapp', 'instagram', 'twitter', 'facebook',
]);

function matchesWordOrSubstring(text: string, token: string): boolean {
  if (!token) return false;
  if (/^[a-z0-9][a-z0-9 -]*$/i.test(token)) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Multi-word tokens ("semester i", "elective i") and ambiguous short roots keep strict plural boundaries
    if (token.includes(' ') || STRICT_BOUNDARY_TOKENS.has(token) || token.length <= 4) {
      return new RegExp(`\\b${escaped}(?:s|es)?\\b`, 'i').test(text);
    }
    // Morphological inflection matching for longer English words (e.g. expect->expected, graduate->graduation, study->studied)
    const stem = token.endsWith('y')
      ? `${token.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:y|ies|ied|ying)`
      : token.endsWith('e')
        ? `${token.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:e|es|ed|ing|ion|ation|en)?`
        : `${escaped}(?:s|es|ed|ing|er|ers|ion|ation|al|ly)?`;
    if (new RegExp(`\\b${stem}\\b`, 'i').test(text)) {
      return true;
    }
    if (token.endsWith('s') && !/(?:ss|us|is)$/i.test(token)) {
      const singular = token.slice(0, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${singular}(?:s|es|ed|ing)?\\b`, 'i').test(text);
    }
    return false;
  }
  return text.includes(token);
}

export class RetrievalEngine {
  private db: DatabaseQuerier;

  constructor(db: DatabaseQuerier) {
    this.db = db;
  }

  /**
   * Retrieves authorized knowledge records using strict parameterized SQL visibility filtering,
   * cross-script Hindi/Hinglish normalization, BM25-inspired IDF weighting, and intent boosting.
   */
  async retrieve(options: RetrievalOptions): Promise<RetrievalResult[]> {
    const parsed = parseQuery(options.query);
    const rawVis = options.visibility && options.visibility.length > 0 ? options.visibility : ['public'];
    // Validate strictly against known visibility enum values (defense in depth)
    const visibilityList: Visibility[] = rawVis.filter((v): v is Visibility => v === 'public' || v === 'private');
    if (visibilityList.length === 0) {
      return [];
    }

    const limit = options.limit || 4;
    const minScore = options.min_score !== undefined ? options.min_score : 5;

    if (parsed.expandedTokens.length === 0 && !parsed.isHindi) {
      return [];
    }

    // 1. Parameterized SQL fetch constrained by allowed visibility BEFORE ranking
    const visPlaceholders = visibilityList.map(() => '?').join(', ');
    const queryParams: any[] = [...visibilityList];
    let baseSql = `
      SELECT r.id, r.source_id, r.heading_path, r.title, r.content, r.category,
             r.visibility, r.language, r.content_hash, r.version, r.status, r.metadata
      FROM knowledge_records r
      WHERE r.visibility IN (${visPlaceholders}) AND r.status = 'active'
    `;

    if (options.category) {
      baseSql += ` AND r.category = ?`;
      queryParams.push(options.category);
    }

    const candidateRecords = await this.db.query<KnowledgeRecord>(baseSql, queryParams);
    if (!candidateRecords || candidateRecords.length === 0) {
      return [];
    }

    // Defense-in-depth invariant: ensure no unauthorized visibility exists in candidates even with custom mocks
    const visSet = new Set(visibilityList);
    const authorizedCandidates = candidateRecords.filter(r => visSet.has(r.visibility));
    if (authorizedCandidates.length === 0) {
      return [];
    }

    // 2. Parameterized batch fetch for tags and aliases
    const recordIds = authorizedCandidates.map(r => r.id);
    const idPlaceholders = recordIds.map(() => '?').join(', ');

    const tagsRows = await this.db.query<{ record_id: string; tag: string }>(
      `SELECT record_id, tag FROM knowledge_tags WHERE record_id IN (${idPlaceholders})`,
      recordIds
    );
    const tagsMap = new Map<string, Set<string>>();
    for (const row of tagsRows) {
      if (!tagsMap.has(row.record_id)) tagsMap.set(row.record_id, new Set());
      tagsMap.get(row.record_id)!.add(row.tag.toLowerCase());
    }

    const aliasesRows = await this.db.query<{ record_id: string; alias: string; language: string }>(
      `SELECT record_id, alias, language FROM knowledge_aliases WHERE record_id IN (${idPlaceholders})`,
      recordIds
    );
    const aliasesMap = new Map<string, Array<{ alias: string; language: string }>>();
    for (const row of aliasesRows) {
      if (!aliasesMap.has(row.record_id)) aliasesMap.set(row.record_id, []);
      aliasesMap.get(row.record_id)!.push(row);
    }

    // 3. Precompute Corpus Document Frequencies (IDF) across authorized records (< 0.5ms for ~99 records)
    const topicalTokens = parsed.topicalTokens;
    const allSearchTokens = Array.from(new Set([...parsed.tokens, ...parsed.expandedTokens])).filter(
      t => !HUMAN_SUBJECT_ANCHORS.has(t)
    );
    const searchTokensForScoring = allSearchTokens.length > 0 ? allSearchTokens : parsed.expandedTokens;

    const totalDocs = authorizedCandidates.length;
    const docFreq = new Map<string, number>();
    const lowerCache = new Map<string, { title: string; heading: string; content: string }>();

    for (const rec of authorizedCandidates) {
      const lc = {
        title: rec.title.toLowerCase(),
        heading: rec.heading_path.toLowerCase(),
        content: rec.content.toLowerCase(),
      };
      lowerCache.set(rec.id, lc);
      const rTags = tagsMap.get(rec.id);

      for (const tok of searchTokensForScoring) {
        if (
          rTags?.has(tok) ||
          matchesWordOrSubstring(lc.title, tok) ||
          matchesWordOrSubstring(lc.heading, tok) ||
          matchesWordOrSubstring(lc.content, tok)
        ) {
          docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
        }
      }
    }

    const getIdf = (tok: string): number => {
      const df = docFreq.get(tok) || 0;
      return Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
    };

    const isOverviewIntent =
      options.intent === 'personal_overview' ||
      options.intent === 'personal_evaluation' ||
      topicalTokens.length === 0;
    const isEvaluationIntent = options.intent === 'personal_evaluation';
    const isProjectsIntent = options.intent === 'personal_projects';
    const isSkillsIntent =
      options.intent === 'personal_technical_skills' ||
      (options.intent === 'followup_simplify' && parsed.expandedTokens.includes('skills'));

    // 4. Score & filter candidates
    const scoredResults: RetrievalResult[] = [];
    const rawNorm = normalizeText(options.query);

    for (const record of authorizedCandidates) {
      // Suppress internal LLM handling / meta limitation sections unless explicitly queried
      if (!options.includeMetaRules && META_RULE_RECORD_IDS.has(record.id)) {
        continue;
      }

      // Application-level disclosure guardrail (education.md: School marks only on explicit ask + authorized requester)
      if (record.id === 'education-school-education') {
        if (!options.explicitSchoolMarksRequested || !visSet.has('private')) {
          continue;
        }
      }

      const lc = lowerCache.get(record.id)!;
      const recordTags = tagsMap.get(record.id) || new Set<string>();
      const recordAliases = aliasesMap.get(record.id) || [];
      const syns = CATEGORY_SYNONYMS[record.category.toLowerCase()] || [];

      // Check direct Hindi/Multilingual alias hit on non-anchor tokens
      const hasAliasTopicalMatch = recordAliases.some(a => {
        const la = normalizeText(a.alias);
        if (!la || la === 'ayush' || la === 'raj' || la === 'ayush raj' || la === 'आयुष' || la === 'राज' || la === 'आयुष राज') {
          return false;
        }
        return rawNorm.includes(la) || (a.language === 'hi' && options.query.includes(a.alias));
      });

      const blockedPublicSchoolQuery = Boolean(
        options.explicitSchoolMarksRequested && !visSet.has('private')
      );

      // Ignore negative contact stub lines ("Phone and other contact details: not established.") when only phone/mobile is sought
      const asksPhoneOnly =
        topicalTokens.some(t => t === 'phone' || t === 'mobile' || t === 'whatsapp') &&
        !topicalTokens.some(t => ['email', 'github', 'linkedin', 'portfolio', 'kaggle', 'links', 'website'].includes(t));
      const sanitizedContentForPhone = asksPhoneOnly
        ? lc.content.replace(/phone\s+and\s+other\s+contact\s+details:\s*not\s+established\.?/gi, '')
        : lc.content;

      const matchesTopicalToken = (t: string): boolean =>
        recordTags.has(t) ||
        matchesWordOrSubstring(lc.title, t) ||
        matchesWordOrSubstring(lc.heading, t) ||
        matchesWordOrSubstring(sanitizedContentForPhone, t) ||
        syns.includes(t);

      const strongTopicalTokens = topicalTokens.filter(t => !WEAK_TOPICAL_TOKENS.has(t));
      const matchedStrongCount = strongTopicalTokens.filter(matchesTopicalToken).length;
      const matchedAnyTopicalCount = topicalTokens.filter(matchesTopicalToken).length;

      // Guard against compound unknown queries ("mother's maiden name" matching "name", "summer vacation" matching "Summer Project")
      // Allow explicit multi-part queries ("CGPA, salary and previous employment history") to still return independently verified records.
      const ungroundedMarkers = strongTopicalTokens.filter(t => UNGROUNDED_MARKER_TOKENS.has(t));
      const isMultiPartQuery = /\band\b|,|&/i.test(options.query);
      const nonUngroundedStrong = strongTopicalTokens.filter(t => !UNGROUNDED_MARKER_TOKENS.has(t) && t !== 'name');
      const matchedNonUngroundedCount = isMultiPartQuery ? nonUngroundedStrong.filter(matchesTopicalToken).length : 0;
      const missingAllUngroundedMarkers =
        ungroundedMarkers.length > 0 &&
        !ungroundedMarkers.some(matchesTopicalToken) &&
        matchedNonUngroundedCount === 0;

      const hasTopicalMatch =
        !blockedPublicSchoolQuery &&
        !missingAllUngroundedMarkers &&
        (isEvaluationIntent ||
          topicalTokens.length === 0 ||
          hasAliasTopicalMatch ||
          (strongTopicalTokens.length > 0 ? matchedStrongCount >= 1 : matchedAnyTopicalCount >= 1));

      // Topical Discrimination Filter: if specific topic requested and zero match, discard
      if (!isEvaluationIntent && topicalTokens.length > 0 && !hasTopicalMatch) {
        continue;
      }

      let score = 0;
      const reasons: string[] = [];

      // A. Multilingual Alias Matching (ignores bare global subject anchor aliases for topical queries)
      for (const aliasItem of recordAliases) {
        const lowerAlias = normalizeText(aliasItem.alias);
        const isGlobalAnchorAlias = ['ayush raj', 'ayush', 'raj', 'आयुष राज', 'आयुष', 'राज'].includes(lowerAlias);
        if (isGlobalAnchorAlias && !isOverviewIntent) {
          continue;
        }

        if (lowerAlias && (parsed.normalized.includes(lowerAlias) || (lowerAlias.length > 4 && lowerAlias.includes(parsed.normalized)))) {
          const pts = isGlobalAnchorAlias ? 15 : 45;
          score += pts;
          reasons.push(`Alias match: "${aliasItem.alias}" (+${pts})`);
          break;
        }

        const aliasTokens = lowerAlias.split(/\s+/).filter(t => t.length > 2 && !HUMAN_SUBJECT_ANCHORS.has(t));
        const overlap = aliasTokens.filter(t => searchTokensForScoring.includes(t)).length;
        if (overlap >= 2) {
          score += 32;
          reasons.push(`Alias multi-token match: "${aliasItem.alias}" (+32)`);
          break;
        }
      }

      // B. Tag Overlap Matching (IDF-boosted)
      for (const token of searchTokensForScoring) {
        if (recordTags.has(token) || recordTags.has(token.replace(/_/g, '-'))) {
          const pts = Math.round(12 + Math.min(getIdf(token) * 4, 14));
          score += pts;
          reasons.push(`Tag match: "${token}" (+${pts})`);
        }
      }

      // C. Title & Heading Path Matching (IDF-boosted)
      for (const token of searchTokensForScoring) {
        const idfBonus = Math.min(getIdf(token) * 5, 16);
        if (matchesWordOrSubstring(lc.title, token)) {
          const pts = Math.round(18 + idfBonus);
          score += pts;
          reasons.push(`Title match: "${token}" (+${pts})`);
        } else if (matchesWordOrSubstring(lc.heading, token)) {
          const pts = Math.round(9 + idfBonus * 0.5);
          score += pts;
          reasons.push(`Heading match: "${token}" (+${pts})`);
        }
      }

      // D. Content Keyword Density (TF-IDF saturation)
      for (const token of searchTokensForScoring) {
        if (token.length > 2 && matchesWordOrSubstring(lc.content, token)) {
          const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const count = (lc.content.match(new RegExp(`\\b${escaped}\\b`, 'gi')) || []).length;
          if (count > 0) {
            const tf = count / (count + 1.5); // BM25 TF saturation
            const added = Math.round(Math.min(tf * getIdf(token) * 10, 28));
            if (added > 0) {
              score += added;
              reasons.push(`Content TF-IDF "${token}" (${count}x, +${added})`);
            }
          }
        }
      }

      // E. Category Synonyms Synergy
      for (const syn of syns) {
        if (searchTokensForScoring.includes(syn) || (syn.length > 3 && parsed.normalized.includes(syn))) {
          score += 25;
          reasons.push(`Category synergy "${syn}" -> ${record.category} (+25)`);
          break;
        }
      }

      // F. Devanagari Hindi Direct Alias Match
      if (parsed.isHindi) {
        for (const aliasItem of recordAliases) {
          if (aliasItem.language === 'hi' && options.query.includes(aliasItem.alias)) {
            const isGlobalHindiAnchor = ['आयुष राज', 'आयुष', 'राज'].includes(aliasItem.alias.trim());
            const pts = isGlobalHindiAnchor ? 20 : 50;
            score += pts;
            reasons.push(`Hindi alias match: "${aliasItem.alias}" (+${pts})`);
          }
        }
      }

      // G. Intent-Specific Precision & Multi-Facet Boosting
      if (isEvaluationIntent) {
        if (record.id === 'technical-career-and-professional-identity' || record.id === 'technical-backend-api-design-intern-authbridge-tec') {
          score += 75;
          reasons.push('Evaluation anchor: career/internship (+75)');
        } else if (record.id === 'technical-technical-skills' || record.id === 'education-education') {
          score += 68;
          reasons.push('Evaluation anchor: skills/education (+68)');
        } else if (['technical-dollar-hegemony', 'technical-cargovision-ai', 'technical-commoditychain'].includes(record.id)) {
          score += 62;
          reasons.push('Evaluation anchor: flagship AI/engineering project (+62)');
        } else if (record.id === 'identity-personal-principles' || record.id === 'identity-personality') {
          score += 48;
          reasons.push('Evaluation anchor: principles/personality (+48)');
        } else if (record.id === 'education-outstanding-information') {
          score += 42;
          reasons.push('Evaluation anchor: scope disclosure (+42)');
        }
      } else if (isOverviewIntent) {
        const isDeeperFollowup = rawNorm.includes('personality') || rawNorm.includes('principles') || rawNorm.includes('authbridge');
        if (isDeeperFollowup) {
          if (record.id === 'identity-personality') {
            score += 70;
            reasons.push('Deep bio anchor: personality (+70)');
          } else if (record.id === 'technical-backend-api-design-intern-authbridge-tec') {
            score += 65;
            reasons.push('Deep bio anchor: authbridge-internship (+65)');
          } else if (record.id === 'technical-commoditychain') {
            score += 55;
            reasons.push('Deep bio anchor: flagship-commoditychain (+55)');
          } else if (record.id === 'identity-personal-principles') {
            score += 45;
            reasons.push('Deep bio anchor: principles (+45)');
          }
        } else {
          if (record.id === 'identity-basic-identity') {
            score += 65;
            reasons.push('Overview anchor: basic-identity (+65)');
          } else if (record.id === 'education-education') {
            score += 60;
            reasons.push('Overview anchor: education (+60)');
          } else if (record.id === 'technical-career-and-professional-identity') {
            score += 55;
            reasons.push('Overview anchor: career-profile (+55)');
          } else if (record.id === 'identity-personality') {
            score += 35;
            reasons.push('Overview anchor: personality (+35)');
          } else if (record.id === 'technical-contact-and-professional-links') {
            score += 30;
            reasons.push('Overview anchor: contact (+30)');
          } else if (record.id === 'identity-name-history') {
            score -= 10;
          }
        }
      }

      if (isProjectsIntent) {
        const asksAiFocus = /\b(ai|ml|machine learning|deep learning|llm|vision|transformer|nlp)\b/i.test(rawNorm);
        if (asksAiFocus && ['technical-dollar-hegemony', 'technical-cargovision-ai', 'technical-commoditychain'].includes(record.id)) {
          score += 95;
          reasons.push('AI flagship project priority boost (+95)');
        } else if (asksAiFocus && ['technical-fitoglobe', 'technical-india-banking-dashboard', 'technical-india-crime-analytics'].includes(record.id)) {
          score += 75;
          reasons.push('Applied AI project boost (+75)');
        } else if (record.id === 'technical-commoditychain') {
          score += 90;
          reasons.push('Top flagship project #1 boost (+90)');
        } else if (['technical-dollar-hegemony', 'technical-cargovision-ai', 'technical-open-workers'].includes(record.id)) {
          score += 75;
          reasons.push('Top flagship project priority boost (+75)');
        } else if (lc.heading.includes('projects >')) {
          score += 45;
          reasons.push('Flagship project section boost (+45)');
        } else if (record.id === 'technical-ayushcmd' && !rawNorm.includes('ayushcmd')) {
          score -= 20;
        }
      }

      if (isSkillsIntent && record.id === 'technical-technical-skills') {
        score += 80;
        reasons.push('Exact technical skills record boost (+80)');
      }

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
