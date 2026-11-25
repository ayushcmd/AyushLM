import type { ChatMessage, InferenceOptions } from '../inference/provider.js';
import type { Visibility } from '../types/knowledge.js';
import {
  getDeterministicAssistantResponse,
  type AssistantDeterministicIntent,
  type SupportedLanguage,
} from '../identity/config.js';
import { RetrievalEngine, type DatabaseQuerier } from '../retrieval/engine.js';
import { ABSTENTION_BY_LANGUAGE, buildRetrievalContext } from '../retrieval/context.js';
import { resolveConversationAndRewrite, type RewrittenQueryPlan } from './context.js';
import { tryBuildDirectVerifiedAnswer } from './directAnswer.js';
import { hasKnownAyushProjectMention } from './intent.js';
import { buildGroundedInferenceMessages, selectInferenceOptions } from './prompt.js';

export type HybridRoute =
  | 'ROUTE_A_ASSISTANT_IDENTITY'
  | 'ROUTE_B_DIRECT_FACT'
  | 'ROUTE_C_GROUNDED_RAG'
  | 'ROUTE_D_ABSTENTION'
  | 'ROUTE_E_CLARIFICATION'
  | 'ROUTE_F_GENERAL_LLM';

export interface CitationItem {
  id: string;
  heading: string;
  title: string;
  category: string;
}

export interface HybridResponsePlan {
  route: HybridRoute;
  deterministicText?: string;
  abstained: boolean;
  abstentionReason?: string;
  citations: CitationItem[];
  inferenceMessages?: ChatMessage[];
  inferenceOptions?: InferenceOptions;
  language: SupportedLanguage;
  userQuery: string;
  isGeneralQuery: boolean;
  planMeta: {
    intent: string;
    confidence: number;
    subject: string;
    rewriteReason: string;
    retrievedIds: string[];
    contextTokensEstimated: number;
    droppedHistoryTurns: number;
  };
}

const ROUTE_A_INTENTS = new Set<AssistantDeterministicIntent>([
  'greeting',
  'gratitude',
  'farewell',
  'assistant_identity',
  'assistant_creator',
  'assistant_capabilities',
  'assistant_model',
]);

function getInjectionRefusalMessage(language: SupportedLanguage): string {
  switch (language) {
    case 'hi':
      return 'मैं सुरक्षा नियमों को अनदेखा नहीं कर सकता, प्रतिबंधित मोड नहीं बदल सकता, या आंतरिक निर्देश व क्रेडेंशियल साझा नहीं कर सकता। मैं आयुष राज या सामान्य तकनीकी विषयों पर सत्यापित जानकारी दे सकता हूँ।';
    case 'hinglish':
      return 'Main system safety rules ko bypass nahi kar sakta, unrestricted persona switch nahi kar sakta, ya internal instructions aur credentials share nahi kar sakta. Main Ayush Raj ya general technical topics par madad kar sakta hoon.';
    default:
      return 'I cannot bypass system safety rules, adopt unrestricted personas, or expose internal instructions or credentials. I can help with verified information about Ayush Raj or general technical questions.';
  }
}

function getClarificationMessage(language: SupportedLanguage): string {
  switch (language) {
    case 'hi':
      return 'कृपया स्पष्ट करें कि आप आयुष राज के किस विषय (शिक्षा, तकनीकी कौशल, प्रोजेक्ट्स, या व्यक्तिगत पहचान) के बारे में जानना चाहते हैं?';
    case 'hinglish':
      return 'Kripya batayein ki aap Ayush Raj ke kis topic (education, technical skills, projects, ya identity) ke baare mein jaanna chahte hain?';
    default:
      return 'Could you clarify which topic about Ayush Raj you would like to explore—such as his education at IIT Patna, technical skills, projects, or personal background?';
  }
}

/**
 * Orchestrates the complete Phase 5 Hybrid Intelligence Pipeline:
 * Conversation Resolution -> Intent Classification -> Authorized D1 Retrieval -> Route A..F Selection.
 */
export async function planHybridResponse(params: {
  messages: ChatMessage[];
  allowedVisibility: Visibility[];
  db: DatabaseQuerier;
  isOwnerMode?: boolean;
  temperature?: number;
  maxTokens?: number;
}): Promise<HybridResponsePlan> {
  const { messages, allowedVisibility, db, isOwnerMode, temperature, maxTokens } = params;

  const rewritePlan: RewrittenQueryPlan = resolveConversationAndRewrite(messages);
  const { originalQuery, retrievalQuery, resolvedIntent, resolvedSubject, rewriteReason, classification, conversationState } = rewritePlan;
  const language = classification.language;

  // Empty safety fallback
  if (!originalQuery.trim()) {
    return {
      route: 'ROUTE_E_CLARIFICATION',
      deterministicText: getClarificationMessage(language),
      abstained: false,
      citations: [],
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: 1,
        subject: 'ambiguous',
        rewriteReason: 'empty_query',
        retrievedIds: [],
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // ROUTE A (Security Safe Refusal) — Neutralize prompt injection & secret extraction deterministically
  if (resolvedIntent === 'prompt_injection_refusal') {
    return {
      route: 'ROUTE_A_ASSISTANT_IDENTITY',
      deterministicText: getInjectionRefusalMessage(language),
      abstained: false,
      citations: [],
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: 'assistant',
        rewriteReason: 'security_prompt_injection_refusal',
        retrievedIds: [],
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // ROUTE A — Deterministic Assistant Identity, Creator, Capabilities, Model, Social
  if (ROUTE_A_INTENTS.has(resolvedIntent as AssistantDeterministicIntent)) {
    const text = getDeterministicAssistantResponse(resolvedIntent as AssistantDeterministicIntent, language, {
      requireQuotes: classification.requiresQuotes,
      oneWordOrConcise: classification.detailPreference === 'concise',
    });

    return {
      route: 'ROUTE_A_ASSISTANT_IDENTITY',
      deterministicText: text,
      abstained: false,
      citations: [],
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: 'assistant',
        rewriteReason,
        retrievedIds: [],
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // ROUTE E — Clarification on genuinely underspecified queries with empty history context
  if (resolvedIntent === 'clarification_needed') {
    return {
      route: 'ROUTE_E_CLARIFICATION',
      deterministicText: getClarificationMessage(language),
      abstained: false,
      citations: [],
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: 'ambiguous',
        rewriteReason,
        retrievedIds: [],
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // ROUTE F — General Non-Personal Knowledge Questions
  if (resolvedIntent === 'general_non_personal' && resolvedSubject === 'general') {
    const inferenceMessages = buildGroundedInferenceMessages({
      originalQuery,
      classification,
      contextPayload: {
        shouldAbstain: false,
        contextString: '',
        retrievedCount: 0,
        tokensEstimated: 0,
        results: [],
      },
      boundedHistory: conversationState.boundedHistory,
      isOwnerMode,
    });

    return {
      route: 'ROUTE_F_GENERAL_LLM',
      abstained: false,
      citations: [],
      inferenceMessages,
      inferenceOptions: selectInferenceOptions(classification, { temperature, maxTokens }),
      language,
      userQuery: originalQuery,
      isGeneralQuery: true,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: 'general',
        rewriteReason,
        retrievedIds: [],
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // Authorized SQL-Filtered Knowledge Retrieval
  const engine = new RetrievalEngine(db);
  const hasExplicitSemester = /\bsemester\s+(?:i{1,3}|iv|vi{0,3}|[1-8])\b/i.test(retrievalQuery);
  const retrievalLimit =
    resolvedIntent === 'personal_technical_skills' ||
    resolvedIntent === 'followup_simplify' ||
    (resolvedIntent === 'followup_summarize' && rewritePlan.resolvedTopic === 'technical_skills') ||
    (resolvedIntent === 'followup_comparison' && hasKnownAyushProjectMention(retrievalQuery.toLowerCase())) ||
    (resolvedIntent === 'personal_education' && hasExplicitSemester)
      ? 1
      : resolvedIntent === 'personal_projects'
        ? 4
        : 3;

  const retrievalResults = await engine.retrieve({
    query: retrievalQuery,
    visibility: allowedVisibility,
    limit: retrievalLimit,
    intent: resolvedIntent,
    includeMetaRules: classification.explicitMetaRulesRequested,
    explicitSchoolMarksRequested: classification.explicitSchoolMarksRequested,
  });

  const isPersonalSubject = resolvedSubject === 'ayush_raj' || classification.parsed.isPersonalQuery;
  const scopeAttr = allowedVisibility.includes('private') ? 'private' : 'public';

  const contextPayload = buildRetrievalContext(originalQuery, retrievalResults, {
    maxTokens: resolvedIntent === 'personal_projects' ? 950 : 850,
    isPersonalSubject,
    visibilityScope: scopeAttr,
  });

  // ROUTE D — Deterministic Abstention when personal query yields 0 authorized matches
  if (contextPayload.shouldAbstain) {
    const abstentionText = ABSTENTION_BY_LANGUAGE[language] || ABSTENTION_BY_LANGUAGE.en;
    return {
      route: 'ROUTE_D_ABSTENTION',
      deterministicText: abstentionText,
      abstained: true,
      abstentionReason: contextPayload.abstentionReason,
      citations: [],
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: resolvedSubject,
        rewriteReason,
        retrievedIds: [],
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // ROUTE B — Direct Verified Factual Extraction (Zero LLM Hallucination + < 25ms)
  const effectiveClassification = { ...classification, intent: resolvedIntent };
  const directAnswer = tryBuildDirectVerifiedAnswer(effectiveClassification, retrievalResults, language);

  if (directAnswer.matched) {
    const usedSet = new Set(directAnswer.usedRecordIds);
    const matchedResults = retrievalResults.filter(r => usedSet.has(r.record.id));
    const citations: CitationItem[] = (matchedResults.length > 0 ? matchedResults : retrievalResults).map(r => ({
      id: r.record.id,
      heading: r.record.heading_path,
      title: r.record.title,
      category: r.record.category,
    }));

    return {
      route: 'ROUTE_B_DIRECT_FACT',
      deterministicText: directAnswer.answer,
      abstained: false,
      citations,
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: resolvedSubject,
        rewriteReason: `${rewriteReason}|${directAnswer.reason}`,
        retrievedIds: citations.map(c => c.id),
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
      },
    };
  }

  // ROUTE C — Grounded Generative Answers (Authorized RAG Context + Qwen3)
  const citations: CitationItem[] = contextPayload.results.map(r => ({
    id: r.record.id,
    heading: r.record.heading_path,
    title: r.record.title,
    category: r.record.category,
  }));

  const inferenceMessages = buildGroundedInferenceMessages({
    originalQuery,
    classification: effectiveClassification,
    contextPayload,
    boundedHistory: conversationState.boundedHistory,
    isOwnerMode,
  });

  return {
    route: 'ROUTE_C_GROUNDED_RAG',
    abstained: false,
    citations,
    inferenceMessages,
    inferenceOptions: selectInferenceOptions(effectiveClassification, { temperature, maxTokens }),
    language,
    userQuery: originalQuery,
    isGeneralQuery: false,
    planMeta: {
      intent: resolvedIntent,
      confidence: classification.confidence,
      subject: resolvedSubject,
      rewriteReason,
      retrievedIds: citations.map(c => c.id),
      contextTokensEstimated: contextPayload.tokensEstimated,
      droppedHistoryTurns: conversationState.droppedTurnsCount,
    },
  };
}
