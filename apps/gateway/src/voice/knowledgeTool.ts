import { z } from 'zod';
import { RetrievalEngine, type DatabaseQuerier } from '../retrieval/engine.js';
import type { ResolvedVoiceConfig } from '../config/voiceConfig.js';
import { containsCredentialPattern } from '../intelligence/privacyPolicy.js';

export const VOICE_TOOL_NAME = 'lookup_public_knowledge';

export const LOOKUP_PUBLIC_KNOWLEDGE_DECLARATION = {
  name: VOICE_TOOL_NAME,
  description:
    'Search AyushLM verified public knowledge about Ayush Raj (education, projects, skills, background, interests). Returns public factual excerpts only.',
  behavior: 'BLOCKING',
  parameters: {
    type: 'OBJECT',
    properties: {
      query: {
        type: 'STRING',
        description: 'Concise search query about Ayush Raj (e.g. "IIT Patna degree", "projects", "technical skills").',
      },
    },
    required: ['query'],
  },
} as const;

const LookupArgsSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, 'Query must be at least 2 characters.')
    .max(200, 'Query must not exceed 200 characters.'),
});

const SQL_INJECTION_PATTERN = /\b(SELECT\s+\*|DROP\s+TABLE|UNION\s+SELECT|INSERT\s+INTO|DELETE\s+FROM|ALTER\s+TABLE)\b|--|;/i;

export interface VoiceKnowledgeFact {
  id: string;
  category: string;
  title: string;
  excerpt: string;
}

export interface VoiceKnowledgeLookupResult {
  allowed: boolean;
  found: boolean;
  facts: VoiceKnowledgeFact[];
  note: string;
}

/**
 * Executes a strictly bounded, public-only knowledge lookup for Gemini Live sessions.
 * Never queries private records and never executes arbitrary SQL.
 */
export async function executePublicKnowledgeLookup(
  db: DatabaseQuerier | undefined | null,
  rawArgs: unknown,
  voiceConfig: Pick<ResolvedVoiceConfig, 'allowPublicKnowledge'>
): Promise<VoiceKnowledgeLookupResult> {
  if (!voiceConfig.allowPublicKnowledge) {
    return {
      allowed: false,
      found: false,
      facts: [],
      note: 'Public knowledge voice lookup is disabled by owner privacy configuration.',
    };
  }

  const parsed = LookupArgsSchema.safeParse(rawArgs);
  if (!parsed.success) {
    return {
      allowed: true,
      found: false,
      facts: [],
      note: 'Invalid lookup query argument.',
    };
  }

  const query = parsed.data.query;
  if (SQL_INJECTION_PATTERN.test(query)) {
    return {
      allowed: true,
      found: false,
      facts: [],
      note: 'Rejected disallowed query syntax.',
    };
  }

  if (!db) {
    return {
      allowed: true,
      found: false,
      facts: [],
      note: 'Knowledge store is currently unavailable.',
    };
  }

  const engine = new RetrievalEngine(db);
  const results = await engine.retrieve({
    query,
    visibility: ['public'],
    limit: 4,
  });

  const safeFacts: VoiceKnowledgeFact[] = [];
  for (const item of results) {
    if (item.record.visibility !== 'public') {
      continue;
    }
    const content = (item.record.content || '').replace(/\s+/g, ' ').trim();
    if (!content || containsCredentialPattern(content)) {
      continue;
    }
    safeFacts.push({
      id: item.record.id,
      category: item.record.category,
      title: item.record.title,
      excerpt: content.length > 380 ? `${content.slice(0, 377)}...` : content,
    });
    if (safeFacts.length >= 4) break;
  }

  if (safeFacts.length === 0) {
    return {
      allowed: true,
      found: false,
      facts: [],
      note: 'No matching verified public knowledge records were found. Acknowledge this limitation honestly without inventing details.',
    };
  }

  return {
    allowed: true,
    found: true,
    facts: safeFacts,
    note: 'Factual public data only. Summarize naturally in speech without reading IDs or Markdown syntax.',
  };
}
