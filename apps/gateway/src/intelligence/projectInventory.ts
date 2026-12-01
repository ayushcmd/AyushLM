import type { SupportedLanguage } from '../identity/config.js';
import type { DatabaseQuerier } from '../retrieval/engine.js';
import { normalizeText } from '../retrieval/normalizer.js';
import type { KnowledgeRecord, Visibility } from '../types/knowledge.js';

export type ProjectTier = 'flagship' | 'additional';

export interface ProjectInventoryItem {
  id: string;
  title: string;
  headingPath: string;
  tier: ProjectTier;
  content: string;
  conciseSummary: string;
  detailedSummary: string;
  technologies: string;
  repoUrl?: string;
  liveUrl?: string;
  matchTerms: string[];
  ordinalScore: number;
}

const FLAGSHIP_PRIORITY_ORDER: string[] = [
  'technical-commoditychain',
  'technical-dollar-hegemony',
  'technical-cargovision-ai',
  'technical-open-workers',
  'technical-cloud-monitor',
  'technical-pdfkholo',
  'technical-fitoglobe',
  'technical-nettracker',
  'technical-way-to-doomsday',
  'technical-india-banking-dashboard',
  'technical-india-crime-analytics',
  'technical-aqi-powerbi-dashboard',
];

function splitCamelAndSymbols(input: string): string[] {
  const spacedCamel = input.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  const normA = normalizeText(input);
  const normB = normalizeText(spacedCamel);
  const compact = normA.replace(/\s+/g, '');
  const terms = new Set<string>();
  if (normA.length >= 3) terms.add(normA);
  if (normB.length >= 3) terms.add(normB);
  if (compact.length >= 4) terms.add(compact);
  return Array.from(terms);
}

function cleanLineField(content: string, prefixRe: RegExp): string | undefined {
  for (const line of content.split(/\r?\n/)) {
    const clean = line.replace(/^[-*]\s+/, '').trim();
    const m = clean.match(prefixRe);
    if (m?.[1]) return m[1].trim();
  }
  return undefined;
}

function sanitizeEditorialNotes(text: string): string {
  return text
    .replace(
      /GitHub profile calls the index[^.;\n]*;\s*portfolio calls it[^.;\n]*;\s*confirm the canonical name\.?/gi,
      'The index is referred to as Dollar Stress Index / Dollar Supremacy Index (DSI).'
    )
    .replace(/\bconfirm the canonical name\.?/gi, '')
    .replace(/\n*Interpretation note:[^\n]*/gi, '')
    .replace(/Source:\s*user-provided educational history\.?/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractBodySummary(content: string, title: string): { concise: string; detailed: string; technologies: string } {
  const lines = sanitizeEditorialNotes(content)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const proseLines: string[] = [];
  const highlights: string[] = [];
  let techLine = '';

  for (const line of lines) {
    if (/^[-*]?\s*(?:Repository|Repo|Live|URL|Link|Links)\s*:/i.test(line)) {
      continue;
    }
    const techMatch = line.match(/^[-*]?\s*(?:Tech(?:nology)?\s*Stack|Technologies|Stack|Built\s+with)\s*:\s*(.+)$/i);
    if (techMatch) {
      techLine = techMatch[1].trim();
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      highlights.push(line.replace(/^[-*]\s+/, '').trim());
    } else {
      proseLines.push(line);
    }
  }

  const prose = proseLines.join(' ').replace(/\s+/g, ' ').trim();
  const detailedParts: string[] = [];
  if (prose) {
    detailedParts.push(prose);
  }
  if (highlights.length > 0 && highlights.join(' ').length > 10) {
    const hJoined = highlights.slice(0, 3).join('; ');
    if (!prose.includes(hJoined)) {
      detailedParts.push(hJoined);
    }
  }
  if (techLine && !prose.toLowerCase().includes(techLine.toLowerCase())) {
    detailedParts.push(`Tech: ${techLine}`);
  }

  const combined = detailedParts.join(' — ').trim() || `${title} project documented in Ayush Raj's portfolio.`;

  // Sentence-aware concise slice without abrupt mid-word cutoffs
  const firstSentenceMatch = (prose || combined).match(/^.{20,220}?(?<!\b(?:Next|D3|Chart|Three|Node|Dr|Mr))\.(?:\s|$)/);
  let concise = firstSentenceMatch ? firstSentenceMatch[0].trim() : combined;
  if (concise.length > 210) {
    const cut = concise.lastIndexOf(' ', 205);
    concise = `${concise.slice(0, cut > 80 ? cut : 205).trim()}...`;
  }

  // Detailed keeps rich complete points without chopping sentences
  let detailed = combined;
  if (detailed.length > 420) {
    const cut = detailed.lastIndexOf('. ', 410);
    if (cut > 180) {
      detailed = detailed.slice(0, cut + 1).trim();
    } else {
      const sp = detailed.lastIndexOf(' ', 410);
      detailed = `${detailed.slice(0, sp > 180 ? sp : 410).trim()}...`;
    }
  }

  return {
    concise,
    detailed,
    technologies: techLine,
  };
}

function classifyProjectRecord(record: KnowledgeRecord): ProjectTier | null {
  const hp = record.heading_path.toLowerCase();
  if (hp.includes('additional projects and documentation repositories >') || hp.includes('additional projects >')) {
    return 'additional';
  }
  if (hp.includes('projects >')) {
    return 'flagship';
  }
  return null;
}

/**
 * Dynamically loads all authorized projects & repositories directly from D1
 * without relying on static hardcoded project catalogs in application code.
 */
export async function loadAuthorizedProjects(
  db: DatabaseQuerier,
  visibility: Visibility[]
): Promise<ProjectInventoryItem[]> {
  const validVis = visibility.filter((v): v is Visibility => v === 'public' || v === 'private');
  if (validVis.length === 0) return [];

  const visPlaceholders = validVis.map(() => '?').join(', ');
  const sql = `
    SELECT id, source_id, heading_path, title, content, category,
           visibility, language, content_hash, version, status, metadata
    FROM knowledge_records
    WHERE visibility IN (${visPlaceholders})
      AND status = 'active'
      AND (LOWER(heading_path) LIKE '%projects >%' OR LOWER(heading_path) LIKE '%additional projects%')
  `;

  const rows = await db.query<KnowledgeRecord>(sql, validVis);
  const visSet = new Set(validVis);

  const items: ProjectInventoryItem[] = [];
  for (const row of rows) {
    if (!visSet.has(row.visibility) || (row.status && row.status !== 'active')) continue;
    const tier = classifyProjectRecord(row);
    if (!tier) continue;
    if (row.id.includes('source-and-llm-handling-rules')) continue;

    const { concise, detailed, technologies } = extractBodySummary(row.content, row.title);
    const repoUrl = cleanLineField(row.content, /^(?:Repository|Repo)\s*:\s*(https?:\/\/\S+)/i);
    const liveUrl = cleanLineField(row.content, /^(?:Live(?:\s+Demo|\s+URL)?|URL)\s*:\s*(https?:\/\/\S+)/i);

    const priorityIdx = FLAGSHIP_PRIORITY_ORDER.indexOf(row.id);
    const ordinalScore =
      tier === 'flagship'
        ? priorityIdx >= 0
          ? priorityIdx
          : 50
        : 1000;

    items.push({
      id: row.id,
      title: row.title,
      headingPath: row.heading_path,
      tier,
      content: row.content,
      conciseSummary: concise,
      detailedSummary: detailed,
      technologies,
      repoUrl,
      liveUrl,
      matchTerms: splitCamelAndSymbols(row.title),
      ordinalScore,
    });
  }

  items.sort((a, b) => {
    if (a.ordinalScore !== b.ordinalScore) return a.ordinalScore - b.ordinalScore;
    return a.title.localeCompare(b.title);
  });

  return items;
}

/**
 * Matches catalog projects mentioned within text in order of appearance.
 */
export function findCatalogProjectsInText(text: string, catalog: ProjectInventoryItem[]): ProjectInventoryItem[] {
  const norm = normalizeText(text);
  const normCompact = norm.replace(/\s+/g, '');
  if (!norm) return [];

  const matchedWithPos: Array<{ item: ProjectInventoryItem; pos: number }> = [];

  for (const item of catalog) {
    let bestPos = Number.POSITIVE_INFINITY;
    for (const term of item.matchTerms) {
      if (term.length < 3) continue;
      // Avoid matching common short English words unless surrounded cleanly or exact title exists
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      const m = regex.exec(norm);
      if (m && m.index < bestPos) {
        bestPos = m.index;
      } else if (term.length >= 6 && !term.includes(' ') && normCompact.includes(term)) {
        const idx = normCompact.indexOf(term);
        if (idx >= 0 && idx < bestPos) bestPos = idx;
      }
    }
    if (Number.isFinite(bestPos)) {
      matchedWithPos.push({ item, pos: bestPos });
    }
  }

  matchedWithPos.sort((a, b) => a.pos - b.pos);
  return matchedWithPos.map((x) => x.item);
}

/**
 * Resolves ordinal references ("tell me more about the second one", "#3") against
 * previously presented project lists or global catalog order.
 */
export function resolveOrdinalProjectReference(
  query: string,
  orderedPresentedProjects: ProjectInventoryItem[],
  catalog: ProjectInventoryItem[]
): ProjectInventoryItem | null {
  const norm = normalizeText(query);
  const pool = orderedPresentedProjects.length > 0 ? orderedPresentedProjects : catalog;
  if (pool.length === 0) return null;

  const ordinalPatterns: Array<[RegExp, number]> = [
    [/\b(?:1st|first|one|#1|number 1|pehla|पहला)\b/i, 0],
    [/\b(?:2nd|second|two|#2|number 2|doosra|dusra|दूसरा)\b/i, 1],
    [/\b(?:3rd|third|three|#3|number 3|teesra|तीसरा)\b/i, 2],
    [/\b(?:4th|fourth|four|#4|number 4|chautha|चौथा)\b/i, 3],
    [/\b(?:5th|fifth|five|#5|number 5)\b/i, 4],
    [/\b(?:last|final|akhiri|आखिरी)\b/i, pool.length - 1],
  ];

  for (const [pattern, idx] of ordinalPatterns) {
    if (pattern.test(norm) && idx >= 0 && idx < pool.length) {
      return pool[idx];
    }
  }

  const numMatch = norm.match(/\bproject\s+(?:#|number\s+)?(\d+)\b/i);
  if (numMatch) {
    const idx = Number.parseInt(numMatch[1], 10) - 1;
    if (idx >= 0 && idx < pool.length) {
      return pool[idx];
    }
  }

  return null;
}

export interface DynamicProjectsResponse {
  answer: string;
  usedRecordIds: string[];
  reason: string;
}

function formatProjectBullet(p: ProjectInventoryItem, detailed: boolean, index?: number): string {
  const body = detailed ? p.detailedSummary : p.conciseSummary;
  const prefix = index !== undefined ? `${index}. ` : '- ';
  return `${prefix}**${p.title}:** ${body}`;
}

/**
 * Constructs rich, complete, non-hallucinated D1-backed responses for:
 * - "I want in points of his projects detailed summary" (full flagship + summary of additional)
 * - "List all his projects" (complete flagship + additional inventory)
 * - "What about other projects?" (excludes previously shown projects; notes exhaustion cleanly)
 * - Overview list queries
 */
export function buildDynamicProjectsAnswer(options: {
  catalog: ProjectInventoryItem[];
  mentionedProjectIds: string[];
  language: SupportedLanguage;
  wantsOtherOrRemaining: boolean;
  wantsDetailed: boolean;
  wantsAllExplicitly: boolean;
}): DynamicProjectsResponse | null {
  const { catalog, mentionedProjectIds, language, wantsOtherOrRemaining, wantsDetailed, wantsAllExplicitly } = options;
  if (catalog.length === 0) return null;

  const seenSet = new Set(mentionedProjectIds);
  const flagshipAll = catalog.filter((p) => p.tier === 'flagship');
  const additionalAll = catalog.filter((p) => p.tier === 'additional');

  // Case 1: Follow-up asking for "other / more / remaining projects"
  if (wantsOtherOrRemaining) {
    const remainingFlagship = flagshipAll.filter((p) => !seenSet.has(p.id));
    const remainingAdditional = additionalAll.filter((p) => !seenSet.has(p.id));
    const remainingAll = [...remainingFlagship, ...remainingAdditional];

    if (remainingAll.length === 0) {
      const msg =
        language === 'hi'
          ? `आयुष राज के सत्यापित नॉलेज बेस में दर्ज सभी **${catalog.length} प्रोजेक्ट्स और रिपॉज़िटरीज़** हम पहले ही देख चुके हैं। यदि आप चाहें तो इनमें से किसी भी विशिष्ट प्रोजेक्ट के आर्किटेक्चर या टेक स्टैक के बारे में पूछ सकते हैं!`
          : language === 'hinglish'
            ? `Ayush Raj ke verified knowledge base mein jitne bhi **${catalog.length} projects aur repositories** hain, woh sab hum cover kar chuke hain. Aap kisi bhi specific project ke tech stack ya architecture ke baare mein detail pooch sakte hain!`
            : `We have already covered all **${catalog.length} verified projects and repositories** currently documented in Ayush Raj's portfolio. If you'd like to dive deeper into any specific system's architecture, stack, or design choices, just name it!`;

      return {
        answer: msg,
        usedRecordIds: catalog.slice(0, 3).map((p) => p.id),
        reason: 'dynamic_projects_exhausted',
      };
    }

    const parts: string[] = [];
    const usedIds: string[] = [];

    if (remainingFlagship.length > 0) {
      const intro =
        language === 'hi'
          ? 'आयुष राज के पहले नहीं बताए गए प्रमुख (Flagship) प्रोजेक्ट्स इस प्रकार हैं:'
          : language === 'hinglish'
            ? 'Pehle cover nahi kiye gaye Ayush Raj ke baaki flagship projects yeh hain:'
            : 'Here are the remaining flagship projects from Ayush Raj’s portfolio that we have not covered yet:';
      parts.push(intro);
      parts.push(remainingFlagship.map((p) => formatProjectBullet(p, true)).join('\n'));
      usedIds.push(...remainingFlagship.map((p) => p.id));
    }

    if (remainingAdditional.length > 0) {
      // If flagship items remain and >5, give additional as follow-up cue unless few remain or flagship already seen
      if (remainingFlagship.length <= 4 || wantsAllExplicitly) {
        const heading =
          remainingFlagship.length > 0
            ? '**Additional Projects & Documentation Repositories:**'
            : language === 'hi'
              ? `प्रमुख प्रोजेक्ट्स के अलावा, आयुष राज की पोर्टफोलियो में **${remainingAdditional.length} अतिरिक्त प्रोजेक्ट्स और रिपॉज़िटरीज़** भी दर्ज हैं:`
              : language === 'hinglish'
                ? `Flagship systems ke alawa Ayush Raj ki portfolio mein **${remainingAdditional.length} aur documented projects aur repositories** hain:`
                : `Beyond the flagship systems already covered, Ayush Raj also has **${remainingAdditional.length} additional documented projects and repositories** in his portfolio:`;

        parts.push(heading);
        parts.push(remainingAdditional.map((p) => formatProjectBullet(p, false)).join('\n'));
        usedIds.push(...remainingAdditional.map((p) => p.id));
      } else {
        parts.push(
          `There are also **${remainingAdditional.length} additional repositories** documented (such as ${remainingAdditional
            .slice(0, 4)
            .map((p) => p.title)
            .join(', ')}). Ask again if you'd like those listed next!`
        );
      }
    }

    return {
      answer: parts.join('\n\n'),
      usedRecordIds: usedIds,
      reason: 'dynamic_remaining_projects',
    };
  }

  // Case 2: Initial or Explicit All/Detailed Summary Project Request
  const flagshipToShow = flagshipAll.length > 0 ? flagshipAll : catalog;
  const includeAdditionalDirectly = wantsAllExplicitly || (flagshipAll.length === 0 && additionalAll.length > 0);
  const usedIds = flagshipToShow.map((p) => p.id);

  const intro =
    language === 'hi'
      ? `आयुष राज के पोर्टफोलियो में दर्ज **${flagshipToShow.length} प्रमुख सत्यापित प्रोजेक्ट्स** का विवरण इस प्रकार है:`
      : language === 'hinglish'
        ? `Ayush Raj ke portfolio mein documented **${flagshipToShow.length} flagship verified projects** yeh hain:`
        : wantsDetailed
          ? `Here is a detailed point-by-point summary of Ayush Raj’s **${flagshipToShow.length} documented flagship projects**:`
          : `Here are the verified flagship projects documented in Ayush Raj’s portfolio (**${flagshipToShow.length} total**):`;

  const blocks: string[] = [
    intro,
    flagshipToShow.map((p, idx) => formatProjectBullet(p, wantsDetailed || flagshipToShow.length <= 15, idx + 1)).join('\n'),
  ];

  if (includeAdditionalDirectly && additionalAll.length > 0) {
    blocks.push(`**Additional Documented Projects & Repositories (${additionalAll.length}):**`);
    blocks.push(additionalAll.map((p) => formatProjectBullet(p, false)).join('\n'));
    usedIds.push(...additionalAll.map((p) => p.id));
  } else if (additionalAll.length > 0) {
    const cue =
      language === 'hi'
        ? `इनके अलावा पोर्टफोलियो में **${additionalAll.length} अतिरिक्त प्रोजेक्ट्स व रिपॉज़िटरीज़** भी शामिल हैं। इनके बारे में जानने के लिए **"other projects"** पूछें!`
        : language === 'hinglish'
          ? `Iske alawa **${additionalAll.length} aur repositories & tools** bhi documented hain. Unke baare mein jaanne ke liye **"what about other projects"** poochh sakte hain!`
          : `Beyond these flagship systems, he also maintains **${additionalAll.length} additional documented repositories and tools** in his portfolio. Ask **"what about other projects"** anytime if you'd like to explore those as well!`;
    blocks.push(cue);
  }

  return {
    answer: blocks.join('\n\n'),
    usedRecordIds: usedIds,
    reason: includeAdditionalDirectly ? 'dynamic_all_projects' : 'dynamic_flagship_projects_summary',
  };
}
