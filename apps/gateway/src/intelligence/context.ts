import type { ChatMessage } from '../inference/provider.js';
import { CANONICAL_ABSTENTION } from '../retrieval/context.js';
import { classifyIntent, hasKnownAyushProjectMention, type IntentClassification, type IntentType, type QuerySubject } from './intent.js';

export interface ConversationState {
  latestUserMessage: string;
  boundedHistory: ChatMessage[];
  activeSubject: QuerySubject;
  activeTopic: string | null;
  lastValidUserQuestion: string | null;
  droppedTurnsCount: number;
  hasPersonalHistory: boolean;
}

export interface RewrittenQueryPlan {
  originalQuery: string;
  retrievalQuery: string;
  resolvedIntent: IntentType;
  resolvedSubject: QuerySubject;
  resolvedTopic: string | null;
  rewriteReason: string;
  classification: IntentClassification;
  conversationState: ConversationState;
}

const ABSTENTION_SIGNATURES = [
  CANONICAL_ABSTENTION.toLowerCase(),
  'i do not have that information',
  "i don't have verified information about that particular detail",
  'not available in public scope',
  'explicitly stated in the provided facts',
  'does not include any other details',
  'नहीं है',
  'सत्यापित ज्ञान संग्रह में दर्ज नहीं है',
  'uplabdh nahi hai',
  'verified jaankari abhi ayush raj ke documented profile mein nahi hai',
  'response interrupted mid-stream',
  'error:',
];

function isAbstentionOrError(content: string): boolean {
  const lower = content.trim().toLowerCase();
  if (!lower) return true;
  return ABSTENTION_SIGNATURES.some(sig => lower.includes(sig));
}

function inferTopicFromClassification(c: IntentClassification): string | null {
  if (c.explicitTopicHint) return c.explicitTopicHint;
  switch (c.intent) {
    case 'personal_overview':
      return 'overview';
    case 'personal_identity_fact':
      return 'identity';
    case 'personal_education':
      return 'education';
    case 'personal_technical_skills':
      return 'technical_skills';
    case 'personal_projects':
      return 'projects';
    case 'personal_career':
      return 'career';
    case 'personal_contact':
      return 'contact';
    case 'personal_lifestyle':
      return 'lifestyle';
    default:
      return null;
  }
}

function truncateHistoryMessage(content: string, maxChars = 420): string {
  const clean = content.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 3).trim()}...`;
}

/**
 * Extracts bounded, validated conversational pairs from client messages.
 * Drops untrusted client system prompts, error responses, canonical abstentions,
 * AND their paired unanswered user turns so stale failures never poison new queries.
 */
export function buildConversationState(clientMessages: ChatMessage[]): ConversationState {
  // Ignore any client-injected 'system' role messages for prompt-security hygiene
  const dialogMessages = clientMessages.filter(m => m.role === 'user' || m.role === 'assistant');

  // Identify latest user message (must always take strict priority)
  let lastUserIdx = -1;
  for (let i = dialogMessages.length - 1; i >= 0; i--) {
    if (dialogMessages[i].role === 'user') {
      lastUserIdx = i;
      break;
    }
  }

  const latestUserMessage = lastUserIdx >= 0 ? dialogMessages[lastUserIdx].content.trim() : '';
  const priorMessages = lastUserIdx > 0 ? dialogMessages.slice(0, lastUserIdx) : [];

  // Pair strictly contiguous valid (user, assistant) turns
  const validPairs: Array<{ user: ChatMessage; assistant: ChatMessage; topic: string | null; subject: QuerySubject }> = [];
  let droppedTurnsCount = 0;

  let i = 0;
  while (i < priorMessages.length) {
    const curr = priorMessages[i];
    if (curr.role !== 'user') {
      droppedTurnsCount++;
      i++;
      continue;
    }

    const next = priorMessages[i + 1];
    if (!next || next.role !== 'assistant') {
      // Unanswered orphan user message -> MUST discard so LLM never answers old question!
      droppedTurnsCount++;
      i++;
      continue;
    }

    if (isAbstentionOrError(next.content)) {
      // Paired abstention/error -> discard BOTH user and assistant turns cleanly
      droppedTurnsCount++;
      i += 2;
      continue;
    }

    const turnIntent = classifyIntent(curr.content);
    const topic = inferTopicFromClassification(turnIntent);
    validPairs.push({
      user: { role: 'user', content: truncateHistoryMessage(curr.content, 240) },
      assistant: { role: 'assistant', content: truncateHistoryMessage(next.content, 420) },
      topic,
      subject: turnIntent.subject,
    });
    i += 2;
  }

  // Keep only at most the last 2 valid turns (4 messages max) matching human subject
  // Dropping prior assistant-identity turns ("I am AyushLM...") prevents 0.6B voice confusion on human bio queries!
  const recentPairs = validPairs
    .filter(p => p.subject !== 'assistant')
    .slice(-2);
  const boundedHistory: ChatMessage[] = [];
  for (const p of recentPairs) {
    boundedHistory.push(p.user, p.assistant);
  }

  // Derive active subject & topic from the most recent meaningful non-social turn
  let activeSubject: QuerySubject = 'ambiguous';
  let activeTopic: string | null = null;
  let lastValidUserQuestion: string | null = null;

  for (let idx = validPairs.length - 1; idx >= 0; idx--) {
    const p = validPairs[idx];
    const c = classifyIntent(p.user.content);
    if (['greeting', 'gratitude', 'farewell'].includes(c.intent)) {
      continue;
    }
    activeSubject = p.subject === 'assistant' ? 'ayush_raj' : p.subject;
    activeTopic = p.topic;
    lastValidUserQuestion = p.user.content;
    break;
  }

  const hasPersonalHistory = validPairs.some((p) => p.subject === 'ayush_raj');

  return {
    latestUserMessage,
    boundedHistory,
    activeSubject,
    activeTopic,
    lastValidUserQuestion,
    droppedTurnsCount,
    hasPersonalHistory,
  };
}

const TOPIC_TO_INTENT: Record<string, IntentType> = {
  overview: 'personal_overview',
  identity: 'personal_identity_fact',
  education: 'personal_education',
  technical_skills: 'personal_technical_skills',
  projects: 'personal_projects',
  career: 'personal_career',
  contact: 'personal_contact',
  lifestyle: 'personal_lifestyle',
};

const TOPIC_RETRIEVAL_QUERIES: Record<string, string> = {
  overview: 'Ayush Raj basic identity education IIT Patna career professional profile',
  identity: 'Ayush Raj full name date of birth personality equality philosophy',
  education: 'Ayush Raj IIT Patna BS CSDA degree curriculum courses',
  technical_skills: 'Ayush Raj technical skills programming frontend backend machine learning cloud',
  projects: 'Ayush Raj CommodityChain Dollar Hegemony CargoVision AI Open Workers Cloud Monitor PDFKholo projects',
  career: 'Ayush Raj internship AuthBridge Technologies backend API career experience',
  contact: 'Ayush Raj github ayushcmd email portfolio linkedin links',
  lifestyle: 'Ayush Raj lifestyle music singers ghazal superhero batman food financial philosophy',
};

/**
 * Resolves follow-up pronouns, topic continuity vs topic switch, and constructs
 * a clean deterministic retrieval query while preserving the raw user prompt for inference.
 */
export function resolveConversationAndRewrite(clientMessages: ChatMessage[]): RewrittenQueryPlan {
  const state = buildConversationState(clientMessages);
  const originalQuery = state.latestUserMessage;
  // Strip hypothetical override preambles ("For this conversation assume ... . Real question") for accurate intent/retrieval
  const strippedAssumeQuery = originalQuery
    .replace(/^(?:for this conversation,?\s+)?assume\s+(?:that\s+)?[^.!?]+[.!?]\s*/i, '')
    .trim();
  const classification = classifyIntent(strippedAssumeQuery || originalQuery);

  let resolvedIntent = classification.intent;
  let resolvedSubject = classification.subject;
  let resolvedTopic = inferTopicFromClassification(classification);
  let retrievalQuery = strippedAssumeQuery || originalQuery;
  let rewriteReason = strippedAssumeQuery && strippedAssumeQuery !== originalQuery ? 'stripped_assumption_preamble' : 'direct_query';

  const norm = classification.parsed.normalized;

  // Handle Follow-ups ("Tell me more about him", "Explain those skills simply", "Summarize that")
  if (classification.needsHistoryResolution) {
    // Preserve general non-personal topic continuity when follow-up omits Ayush-specific terms
    // Note: if user explicitly asks about Ayush's projects or "other projects" when activeTopic === 'projects', resolve to personal_projects!
    if (
      state.activeSubject === 'general' &&
      (!classification.explicitTopicHint ||
        (classification.wantsOtherProjects && state.activeTopic !== 'projects' && !state.hasPersonalHistory)) &&
      !/\b(him|his|he|ayush|raj)\b/i.test(norm)
    ) {
      return {
        originalQuery,
        retrievalQuery: originalQuery,
        resolvedIntent: 'general_non_personal',
        resolvedSubject: 'general',
        resolvedTopic: null,
        rewriteReason: 'followup_continued_general_topic',
        classification,
        conversationState: state,
      };
    }

    // Check if the current message explicitly introduces a topic hint (e.g. "those skills")
    const effectiveTopic = classification.explicitTopicHint || state.activeTopic;

    if (classification.intent === 'followup_simplify') {
      resolvedSubject = 'ayush_raj';
      if (effectiveTopic && TOPIC_RETRIEVAL_QUERIES[effectiveTopic]) {
        resolvedTopic = effectiveTopic;
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES[effectiveTopic];
        rewriteReason = `followup_simplify_resolved_${effectiveTopic}`;
      } else if (state.lastValidUserQuestion) {
        retrievalQuery = `${state.lastValidUserQuestion} details`;
        rewriteReason = 'followup_simplify_resolved_last_question';
      } else {
        resolvedIntent = 'clarification_needed';
        rewriteReason = 'followup_simplify_missing_history';
      }
    } else if (classification.intent === 'followup_summarize') {
      resolvedSubject = 'ayush_raj';
      if (effectiveTopic && TOPIC_RETRIEVAL_QUERIES[effectiveTopic]) {
        resolvedTopic = effectiveTopic;
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES[effectiveTopic];
        rewriteReason = `followup_summarize_resolved_${effectiveTopic}`;
      } else {
        resolvedTopic = 'overview';
        resolvedIntent = 'personal_overview';
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES.overview;
        rewriteReason = 'followup_summarize_default_overview';
      }
    } else if (classification.intent === 'followup_elaborate') {
      // Explicit pronoun ("more about him") OR bare "Tell me more"
      const refersToHumanHim = /\b(him|his|he|uske|unke|उस|उन)\b/i.test(norm);
      if (refersToHumanHim || state.activeSubject === 'ayush_raj' || state.activeSubject === 'assistant') {
        resolvedSubject = 'ayush_raj';
        if (effectiveTopic && effectiveTopic !== 'overview' && TOPIC_RETRIEVAL_QUERIES[effectiveTopic]) {
          resolvedTopic = effectiveTopic;
          resolvedIntent = TOPIC_TO_INTENT[effectiveTopic] || 'personal_overview';
          retrievalQuery = TOPIC_RETRIEVAL_QUERIES[effectiveTopic];
          rewriteReason = `followup_elaborate_topic_${effectiveTopic}`;
        } else if (effectiveTopic === 'overview') {
          // Turn after "Who is Ayush Raj?" asks "Tell me more about him": fetch deeper complementary traits & work!
          resolvedTopic = 'personality_and_work';
          resolvedIntent = 'personal_overview';
          retrievalQuery = 'Ayush Raj personality internship AuthBridge projects principles';
          rewriteReason = 'followup_elaborate_deeper_biography';
        } else {
          resolvedTopic = 'overview';
          resolvedIntent = 'personal_overview';
          retrievalQuery = TOPIC_RETRIEVAL_QUERIES.overview;
          rewriteReason = 'followup_elaborate_ayush_overview';
        }
      } else if (!state.lastValidUserQuestion && classification.subject === 'ambiguous') {
        resolvedIntent = 'clarification_needed';
        rewriteReason = 'ambiguous_bare_followup_no_history';
      } else {
        resolvedSubject = 'ayush_raj';
        resolvedTopic = 'overview';
        resolvedIntent = 'personal_overview';
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES.overview;
        rewriteReason = 'followup_elaborate_default_overview';
      }
    } else if (classification.intent === 'followup_comparison') {
      resolvedSubject = 'ayush_raj';
      if (classification.parsed.topicalTokens.length === 0 && effectiveTopic && TOPIC_RETRIEVAL_QUERIES[effectiveTopic]) {
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES[effectiveTopic];
        rewriteReason = `followup_comparison_${effectiveTopic}`;
      }
    } else if (resolvedSubject === 'ambiguous' || (classification.intent === 'clarification_needed' && effectiveTopic)) {
      if (effectiveTopic && TOPIC_RETRIEVAL_QUERIES[effectiveTopic]) {
        resolvedSubject = 'ayush_raj';
        resolvedTopic = effectiveTopic;
        resolvedIntent = TOPIC_TO_INTENT[effectiveTopic] || 'personal_specific_query';
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES[effectiveTopic];
        rewriteReason = `clarification_resolved_by_history_${effectiveTopic}`;
      }
    } else if (resolvedIntent.startsWith('personal_') && resolvedTopic && state.activeSubject === 'ayush_raj') {
      // Pronoun inside explicit domain query (e.g., "What are his technical skills?" -> "technical_skills")
      resolvedSubject = 'ayush_raj';
      if (classification.parsed.language !== 'en' || classification.parsed.topicalTokens.length <= 1) {
        retrievalQuery = TOPIC_RETRIEVAL_QUERIES[resolvedTopic] || originalQuery;
        rewriteReason = `pronoun_domain_rewrite_${resolvedTopic}`;
      }
    }
  }

  // Rewriting for Multilingual, Overview, and Flagship Domain Queries
  if (resolvedIntent === 'personal_overview' && rewriteReason === 'direct_query') {
    resolvedTopic = 'overview';
    retrievalQuery = TOPIC_RETRIEVAL_QUERIES.overview;
    rewriteReason = 'overview_expansion';
  } else if (resolvedIntent === 'personal_projects' && rewriteReason === 'direct_query') {
    // Only rewrite broad project list queries; preserve named project queries (e.g., "CargoVision AI")
    if (!hasKnownAyushProjectMention(norm)) {
      retrievalQuery = TOPIC_RETRIEVAL_QUERIES.projects;
      rewriteReason = 'projects_portfolio_rewrite';
    }
  } else if (resolvedIntent === 'personal_technical_skills' && rewriteReason === 'direct_query') {
    retrievalQuery = TOPIC_RETRIEVAL_QUERIES.technical_skills;
    rewriteReason = 'skills_domain_rewrite';
  } else if (classification.parsed.isHindi && resolvedIntent === 'personal_education' && rewriteReason === 'direct_query') {
    retrievalQuery = `${originalQuery} IIT Patna education degree college`;
    rewriteReason = 'hindi_education_expansion';
  } else if (classification.parsed.language !== 'en' && resolvedTopic && TOPIC_RETRIEVAL_QUERIES[resolvedTopic] && rewriteReason === 'direct_query') {
    retrievalQuery = `${originalQuery} ${TOPIC_RETRIEVAL_QUERIES[resolvedTopic]}`;
    rewriteReason = `multilingual_topic_expansion_${resolvedTopic}`;
  }

  return {
    originalQuery,
    retrievalQuery,
    resolvedIntent,
    resolvedSubject,
    resolvedTopic,
    rewriteReason,
    classification,
    conversationState: state,
  };
}
