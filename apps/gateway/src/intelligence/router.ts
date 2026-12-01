import type { ChatMessage, InferenceOptions } from '../inference/provider.js';
import type { Visibility } from '../types/knowledge.js';
import {
  getDeterministicAssistantResponse,
  type AssistantDeterministicIntent,
  type SupportedLanguage,
} from '../identity/config.js';
import { RetrievalEngine, type DatabaseQuerier } from '../retrieval/engine.js';
import { buildRetrievalContext } from '../retrieval/context.js';
import { resolveConversationAndRewrite, type RewrittenQueryPlan } from './context.js';
import { tryBuildDirectVerifiedAnswer } from './directAnswer.js';
import { hasKnownAyushProjectMention, type IntentClassification } from './intent.js';
import { buildGroundedInferenceMessages } from './prompt.js';
import {
  resolveInferenceConfig,
  type InferenceEnvBindings,
  type ResolvedInferenceConfig,
} from '../config/inferenceConfig.js';
import type { ProviderRegistry } from '../inference/registry.js';
import type { ExecutionTarget } from '../inference/fallback.js';
import {
  evaluateProviderPrivacyPolicy,
  type ExternalPrivacyContext,
} from './privacyPolicy.js';
import {
  buildDynamicProjectsAnswer,
  findCatalogProjectsInText,
  loadAuthorizedProjects,
  resolveOrdinalProjectReference,
  type ProjectInventoryItem,
} from './projectInventory.js';
import { analyzeProjectConversationProgress } from './conversationState.js';
import {
  formatHelpfulUncertainty,
  selectAdaptiveInferenceOptions,
  type CanonicalPolicyRoute,
} from './responsePolicy.js';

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
  policyRoute: CanonicalPolicyRoute;
  routingReason: string;
  deterministicText?: string;
  abstained: boolean;
  abstentionReason?: string;
  citations: CitationItem[];
  inferenceMessages?: ChatMessage[];
  inferenceOptions?: InferenceOptions;
  primaryTarget?: ExecutionTarget;
  fallbackTarget?: ExecutionTarget;
  externalPrivacyContext?: ExternalPrivacyContext;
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
    provider?: string;
    foundationModel?: string;
    deterministicBypass: boolean;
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
  'assistant_version',
]);

const GENERAL_CONVERSATIONAL_INTENTS = new Set([
  'general_non_personal',
  'casual_chat',
  'humor_request',
  'creative_hypothetical',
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
      return 'कृपया स्पष्ट करें कि आप आयुष राज के किस विषय (शिक्षा, तकनीकी कौशल, प्रोजेक्ट्स, या व्यक्तिगत पहचान) के बारे में जानना चाहते हैं? या आप कोई सामान्य तकनीकी या बातचीत का सवाल भी पूछ सकते हैं!';
    case 'hinglish':
      return 'Kripya batayein ki aap Ayush Raj ke kis topic (education, technical skills, projects, ya identity) ke baare mein jaanna chahte hain, ya phir aap koi general question bhi pooch sakte hain!';
    default:
      return 'Could you clarify what you would like to explore—such as Ayush Raj’s IIT Patna education, projects, technical skills, or a general technical or creative topic?';
  }
}

function chooseGroqModelForQuery(classification: IntentClassification, config: ResolvedInferenceConfig): string {
  const isDeepReasoningOrCoding =
    classification.detailPreference === 'detailed' ||
    classification.intent === 'personal_evaluation' ||
    classification.asksProjectSelectionOrRanking ||
    classification.secondaryIntents.length > 0 ||
    /\b(architecture|compare|comparison|algorithm|system design|debug|optimize|refactor|theorem|proof|hire|best|impressive|challenging)\b/i.test(
      classification.parsed.normalized
    );
  return isDeepReasoningOrCoding ? config.groqAdvancedModel : config.groqModel;
}

function selectMultiProviderExecutionTargets(params: {
  classification: IntentClassification;
  config: ResolvedInferenceConfig;
  registry?: ProviderRegistry;
  privacyContext: ExternalPrivacyContext;
  overrides?: { temperature?: number; maxTokens?: number };
  preferGroqForComplexity?: boolean;
}): {
  primaryTarget: ExecutionTarget;
  fallbackTarget?: ExecutionTarget;
  routingReason: string;
} {
  const { classification, config, registry, privacyContext, overrides, preferGroqForComplexity } = params;

  const ollamaOpts = selectAdaptiveInferenceOptions({
    providerId: 'ollama',
    modelId: config.ollamaModel,
    classification,
    overrides,
  });

  const groqModel = chooseGroqModelForQuery(classification, config);
  const groqOpts = selectAdaptiveInferenceOptions({
    providerId: 'groq',
    modelId: groqModel,
    classification,
    overrides,
  });

  const geminiCfg = config.additionalProviders?.gemini;
  const geminiModel = geminiCfg?.model || 'gemini-3.8-flash';
  const geminiOpts = selectAdaptiveInferenceOptions({
    providerId: 'gemini',
    modelId: geminiModel,
    classification,
    overrides,
  });

  const workersAiCfg = config.workersAi;
  const workersAiModel = workersAiCfg?.model || '@cf/zai-org/glm-4.7-flash';
  const workersAiOpts = selectAdaptiveInferenceOptions({
    providerId: 'workers_ai',
    modelId: workersAiModel,
    classification,
    overrides,
  });

  const ollamaTarget = (reason: string): ExecutionTarget => ({
    providerId: 'ollama',
    modelId: config.ollamaModel,
    options: ollamaOpts,
    routingReason: reason,
  });

  const groqTarget = (reason: string): ExecutionTarget => ({
    providerId: 'groq',
    modelId: groqModel,
    options: groqOpts,
    routingReason: reason,
  });

  const geminiTarget = (reason: string): ExecutionTarget => ({
    providerId: 'gemini',
    modelId: geminiModel,
    options: geminiOpts,
    routingReason: reason,
  });

  const workersAiTarget = (reason: string): ExecutionTarget => ({
    providerId: 'workers_ai',
    modelId: workersAiModel,
    options: workersAiOpts,
    routingReason: reason,
  });

  const privacyDecision = evaluateProviderPrivacyPolicy('groq', privacyContext, config);
  const groqRegisteredAndEnabled = registry
    ? registry.isProviderEligible('groq', 'text_generation')
    : config.groqEnabled && config.groqConfigured;

  const groqAllowed =
    config.routingMode !== 'local_only' &&
    groqRegisteredAndEnabled &&
    config.groqEnabled &&
    config.groqConfigured &&
    privacyDecision.allowed;

  const geminiPrivacy = evaluateProviderPrivacyPolicy('gemini', privacyContext, config);
  const geminiRegisteredAndEnabled = registry
    ? registry.isProviderEligible('gemini', 'text_generation')
    : Boolean(geminiCfg?.enabled && geminiCfg?.eligible);
  const geminiAllowed =
    config.routingMode !== 'local_only' &&
    config.routingMode !== 'groq_only' &&
    geminiRegisteredAndEnabled &&
    Boolean(geminiCfg?.enabled) &&
    geminiPrivacy.allowed;

  const workersAiPrivacy = evaluateProviderPrivacyPolicy('workers_ai', privacyContext, config);
  const workersAiRegisteredAndEnabled = registry
    ? registry.isProviderEligible('workers_ai', 'text_generation')
    : Boolean(workersAiCfg?.enabled && workersAiCfg?.eligible);
  const workersAiAllowed =
    config.routingMode !== 'local_only' &&
    config.routingMode !== 'groq_only' &&
    workersAiRegisteredAndEnabled &&
    Boolean(workersAiCfg?.enabled) &&
    workersAiPrivacy.allowed;

  const ollamaAvailable =
    config.ollamaEnabled && (registry ? registry.isProviderEligible('ollama', 'text_generation') : true);

  const alternateGroqModel =
    groqModel === config.groqAdvancedModel ? config.groqModel : config.groqAdvancedModel;
  const groqAlternateFallback: ExecutionTarget | undefined =
    config.fallbackEnabled && groqAllowed && alternateGroqModel !== groqModel
      ? {
          providerId: 'groq',
          modelId: alternateGroqModel,
          options: selectAdaptiveInferenceOptions({
            providerId: 'groq',
            modelId: alternateGroqModel,
            classification,
            overrides,
          }),
          routingReason: `fallback_from_${groqModel}_to_${alternateGroqModel}`,
        }
      : undefined;

  if (config.ollamaEnabled && config.routingMode === 'local_only') {
    const reason = 'routing_mode_local_only';
    return {
      primaryTarget: ollamaTarget(reason),
      routingReason: reason,
    };
  }

  if (config.ollamaEnabled && config.routingMode === 'prefer_qwen') {
    const reason = 'routing_mode_prefer_qwen';
    return {
      primaryTarget: ollamaTarget(reason),
      fallbackTarget: config.fallbackEnabled && groqAllowed ? groqTarget('fallback_from_ollama_to_groq') : undefined,
      routingReason: reason,
    };
  }

  // Context-aware three-provider routing (Section 3):
  // - General conversation & general reasoning -> Gemini 3.8 Flash primary -> Groq 120B -> Workers AI GLM 4.7 Flash
  // - Personal knowledge, recruiter evaluation, project analysis -> Groq GPT-OSS 120B primary -> approved fallbacks
  const preferGeminiPrimary =
    privacyContext.isGeneralConversation &&
    (config.routingMode === 'auto' || config.routingMode === 'prefer_gemini');

  const orderedAllowed: Array<{ target: ExecutionTarget; id: string }> = [];
  if (preferGeminiPrimary) {
    if (geminiAllowed) orderedAllowed.push({ id: 'gemini', target: geminiTarget(`general_conversation_gemini_${geminiModel}`) });
    if (groqAllowed) orderedAllowed.push({ id: 'groq', target: groqTarget(`general_conversation_groq_${groqModel}`) });
    if (workersAiAllowed) orderedAllowed.push({ id: 'workers_ai', target: workersAiTarget(`fallback_workers_ai_${workersAiModel}`) });
  } else {
    if (groqAllowed) {
      const reason = privacyContext.isGeneralConversation
        ? `general_conversation_groq_${groqModel}`
        : `approved_public_rag_groq_${groqModel}`;
      orderedAllowed.push({ id: 'groq', target: groqTarget(reason) });
    }
    if (workersAiAllowed) {
      orderedAllowed.push({ id: 'workers_ai', target: workersAiTarget(`fallback_workers_ai_${workersAiModel}`) });
    }
    if (geminiAllowed) {
      orderedAllowed.push({ id: 'gemini', target: geminiTarget(`fallback_gemini_${geminiModel}`) });
    }
  }

  if (orderedAllowed.length > 0 && (!config.ollamaEnabled || config.routingMode !== 'auto' || privacyContext.isGeneralConversation || Boolean(preferGroqForComplexity) || groqAllowed)) {
    const primary = orderedAllowed[0].target;
    let fallback: ExecutionTarget | undefined = config.fallbackEnabled ? orderedAllowed[1]?.target : undefined;
    if (!fallback && config.fallbackEnabled) {
      if (primary.providerId === 'groq' && ollamaAvailable) {
        fallback = ollamaTarget('fallback_from_groq_to_ollama');
      } else if (primary.providerId === 'groq' && groqAlternateFallback) {
        fallback = groqAlternateFallback;
      }
    }
    return {
      primaryTarget: primary,
      fallbackTarget: fallback,
      routingReason: primary.routingReason,
    };
  }

  if (!config.ollamaEnabled) {
    return {
      primaryTarget: groqTarget('groq_only_policy_blocked'),
      routingReason: !privacyDecision.allowed ? `blocked_${privacyDecision.reason}` : 'external_providers_unavailable',
    };
  }

  const localReason = !privacyDecision.allowed
    ? `local_enforced_${privacyDecision.reason}`
    : !config.groqConfigured
      ? 'local_primary_groq_unconfigured'
      : 'local_primary_routing';

  return {
    primaryTarget: ollamaTarget(localReason),
    fallbackTarget:
      config.fallbackEnabled && groqAllowed ? groqTarget('fallback_from_ollama_to_groq') : undefined,
    routingReason: localReason,
  };
}

/**
 * Orchestrates the Phase 5B Multi-Provider Hybrid Intelligence Pipeline:
 * Conversation State & Entity Progress -> Intent Classification -> Dynamic D1 Inventory & Retrieval -> Privacy Policy -> Provider Routing & Fallback Plan.
 */
export async function planHybridResponse(params: {
  messages: ChatMessage[];
  allowedVisibility: Visibility[];
  db: DatabaseQuerier;
  isOwnerMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  env?: InferenceEnvBindings;
  config?: ResolvedInferenceConfig;
  registry?: ProviderRegistry;
}): Promise<HybridResponsePlan> {
  const { messages, allowedVisibility, db, isOwnerMode, temperature, maxTokens } = params;
  const effectiveConfig = params.config || resolveInferenceConfig(params.env || {}, null);

  const rewritePlan: RewrittenQueryPlan = resolveConversationAndRewrite(messages);
  let { originalQuery, retrievalQuery, resolvedIntent, resolvedSubject, rewriteReason, classification, conversationState } = rewritePlan;
  const language = classification.language;

  // Empty safety fallback
  if (!originalQuery.trim()) {
    const detText = getClarificationMessage(language);
    return {
      route: 'ROUTE_E_CLARIFICATION',
      policyRoute: 'ROUTE_A_DETERMINISTIC_FAST_PATH',
      routingReason: 'empty_query_clarification',
      deterministicText: detText,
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
        provider: 'deterministic',
        foundationModel: 'rule-engine',
        deterministicBypass: true,
      },
    };
  }

  // ROUTE A (Security Safe Refusal)
  if (resolvedIntent === 'prompt_injection_refusal') {
    return {
      route: 'ROUTE_A_ASSISTANT_IDENTITY',
      policyRoute: 'ROUTE_A_DETERMINISTIC_FAST_PATH',
      routingReason: 'security_prompt_injection_refusal',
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
        provider: 'deterministic',
        foundationModel: 'rule-engine',
        deterministicBypass: true,
      },
    };
  }

  // ROUTE A — Deterministic Assistant Identity, Creator, Capabilities, Model, Social
  if (ROUTE_A_INTENTS.has(resolvedIntent as AssistantDeterministicIntent)) {
    const text = getDeterministicAssistantResponse(resolvedIntent as AssistantDeterministicIntent, language, {
      requireQuotes: classification.requiresQuotes,
      oneWordOrConcise: classification.detailPreference === 'concise',
      voiceEnabled: params.env?.VOICE_ENABLED === 'true',
    });

    return {
      route: 'ROUTE_A_ASSISTANT_IDENTITY',
      policyRoute: 'ROUTE_A_DETERMINISTIC_FAST_PATH',
      routingReason: `deterministic_${resolvedIntent}`,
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
        provider: 'deterministic',
        foundationModel: 'rule-engine',
        deterministicBypass: true,
      },
    };
  }

  // Dynamic Project Catalog Loading & Conversation Entity Tracking (used for zero-hardcoding project routing)
  const shouldLoadProjects =
    resolvedIntent === 'personal_projects' ||
    resolvedIntent === 'personal_evaluation' ||
    resolvedIntent === 'general_non_personal' ||
    resolvedIntent === 'followup_elaborate' ||
    resolvedIntent === 'followup_comparison' ||
    classification.mentionsAyushInHumor ||
    classification.isPlatformArchitectureQuestion ||
    classification.secondaryIntents.length > 0 ||
    classification.wantsOtherProjects ||
    classification.hasOrdinalProjectRef;

  let projectCatalog: ProjectInventoryItem[] = [];
  if (shouldLoadProjects) {
    try {
      projectCatalog = await loadAuthorizedProjects(db, allowedVisibility);
    } catch {
      projectCatalog = [];
    }
  }

  const projectProgress = analyzeProjectConversationProgress(messages, projectCatalog, Boolean(isOwnerMode));

  // Dynamic D1 catalog check: catch any newly-synced or niche project title (e.g. "AtmosGrid", "Deluxe Ghazal", "Way to Doomsday")
  if (resolvedIntent === 'general_non_personal' && projectCatalog.length > 0) {
    const catalogHit = findCatalogProjectsInText(originalQuery, projectCatalog);
    if (catalogHit.length > 0) {
      resolvedIntent = 'personal_projects';
      resolvedSubject = 'ayush_raj';
      retrievalQuery = catalogHit.map((p) => p.title).join(' ');
      rewriteReason = `dynamic_catalog_project_match:${catalogHit[0].id}`;
    } else if (classification.wantsOtherProjects && projectProgress.mentionedProjectIds.length > 0) {
      resolvedIntent = 'personal_projects';
      resolvedSubject = 'ayush_raj';
      rewriteReason = 'followup_other_projects_detected';
    }
  }

  // Handle ordinal reference ("explain the second one", "tell me more about project 3")
  let ordinalProjectTarget: ProjectInventoryItem | null = null;
  if (classification.hasOrdinalProjectRef && projectCatalog.length > 0) {
    ordinalProjectTarget = resolveOrdinalProjectReference(
      originalQuery,
      projectProgress.orderedPresentedProjects,
      projectCatalog
    );
    if (ordinalProjectTarget) {
      resolvedIntent = 'personal_projects';
      resolvedSubject = 'ayush_raj';
      retrievalQuery = ordinalProjectTarget.title;
      rewriteReason = `ordinal_project_resolved:${ordinalProjectTarget.id}`;
    }
  }

  // ROUTE E — Clarification on genuinely underspecified queries with empty history context
  if (resolvedIntent === 'clarification_needed') {
    return {
      route: 'ROUTE_E_CLARIFICATION',
      policyRoute: 'ROUTE_A_DETERMINISTIC_FAST_PATH',
      routingReason: 'clarification_needed',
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
        provider: 'deterministic',
        foundationModel: 'rule-engine',
        deterministicBypass: true,
      },
    };
  }

  const effectiveClassification: IntentClassification = {
    ...classification,
    intent: resolvedIntent,
  };

  // ROUTE F — General Knowledge, Casual Chat, Humor & Creative Hypotheticals
  if (GENERAL_CONVERSATIONAL_INTENTS.has(resolvedIntent) && resolvedSubject === 'general') {
    const dropPersonalHistory = projectProgress.hasPrivateHistory || projectProgress.hasPersonalOrPrivateHistory;
    const boundedGeneralHistory = dropPersonalHistory ? [] : conversationState.boundedHistory;

    const inferenceMessages = buildGroundedInferenceMessages({
      originalQuery,
      classification: effectiveClassification,
      contextPayload: {
        shouldAbstain: false,
        contextString: '',
        retrievedCount: 0,
        tokensEstimated: 0,
        results: [],
      },
      boundedHistory: boundedGeneralHistory,
      isOwnerMode,
    });

    const privacyContext: ExternalPrivacyContext = {
      containsPrivateKnowledge: false,
      containsApprovedPublicKnowledge: false,
      isOwnerConversation: Boolean(isOwnerMode),
      hasPrivateOrPersonalHistory: conversationState.hasPersonalHistory,
      isGeneralConversation: true,
    };

    if (!effectiveConfig.ollamaEnabled && (!effectiveConfig.groqEnabled || !effectiveConfig.groqConfigured) &&
        !Object.values(effectiveConfig.additionalProviders || {}).some(p => p.enabled)) {
      const offlineMsg =
        language === 'hi'
          ? 'क्लाउड AI सेवा अभी अस्थायी रूप से कॉन्फ़िगर नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।'
          : language === 'hinglish'
            ? 'Cloud AI inference abhi temporarily unavailable ya unconfigured hai. Kripya thodi der baad dubara try karein.'
            : 'Cloud inference is currently unavailable or not configured. Please retry shortly.';
      return {
        route: 'ROUTE_F_GENERAL_LLM',
        policyRoute: 'ROUTE_E_HELPFUL_UNCERTAINTY',
        routingReason: 'groq_only_offline_no_local_fallback',
        deterministicText: offlineMsg,
        abstained: true,
        abstentionReason: 'groq_unavailable_without_local_runtime',
        citations: [],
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
          provider: 'deterministic',
          foundationModel: 'rule-engine',
          deterministicBypass: true,
        },
      };
    }

    const targetPlan = selectMultiProviderExecutionTargets({
      classification: effectiveClassification,
      config: effectiveConfig,
      registry: params.registry,
      privacyContext,
      overrides: { temperature, maxTokens },
    });

    return {
      route: 'ROUTE_F_GENERAL_LLM',
      policyRoute: 'ROUTE_F_GENERAL_CONVERSATION',
      routingReason: targetPlan.routingReason,
      abstained: false,
      citations: [],
      inferenceMessages,
      inferenceOptions: targetPlan.primaryTarget.options,
      primaryTarget: targetPlan.primaryTarget,
      fallbackTarget: targetPlan.fallbackTarget,
      externalPrivacyContext: privacyContext,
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
        provider: targetPlan.primaryTarget.providerId,
        foundationModel: targetPlan.primaryTarget.modelId,
        deterministicBypass: false,
      },
    };
  }

  // Dynamic Project Inventory & Non-Repeating Follow-Up Handler (Solves Failures A & B!)
  if (resolvedIntent === 'personal_projects' && projectCatalog.length > 0 && !ordinalProjectTarget) {
    const directNamedProjects = findCatalogProjectsInText(originalQuery, projectCatalog);
    const asksArchitectureOrDeepDive =
      directNamedProjects.length > 0 &&
      /\b(why|explain|architecture|how does|how did|work|compare|difference|differ|stack|features)\b/i.test(
        classification.parsed.normalized
      );

    if (
      (directNamedProjects.length === 0 || classification.wantsOtherProjects || classification.wantsAllProjects) &&
      !asksArchitectureOrDeepDive &&
      !classification.asksProjectSelectionOrRanking &&
      classification.requestedCount === undefined &&
      !/\b(why|best|top|impressive|challenging|hardest|strongest|compare|difference|differ|konsa|kaunsa|sabse)\b/i.test(
        classification.parsed.normalized
      ) &&
      classification.detailPreference !== 'simple'
    ) {
      const dynamicProjects = buildDynamicProjectsAnswer({
        catalog: projectCatalog,
        mentionedProjectIds: projectProgress.mentionedProjectIds,
        language,
        wantsOtherOrRemaining: classification.wantsOtherProjects,
        wantsDetailed:
          classification.detailPreference === 'detailed' || classification.requestedFormat === 'bullets',
        wantsAllExplicitly: classification.wantsAllProjects,
      });

      if (dynamicProjects) {
        const usedSet = new Set(dynamicProjects.usedRecordIds);
        const citations: CitationItem[] = projectCatalog
          .filter((p) => usedSet.has(p.id))
          .slice(0, 8)
          .map((p) => ({
            id: p.id,
            heading: p.headingPath,
            title: p.title,
            category: 'technical',
          }));

        return {
          route: 'ROUTE_B_DIRECT_FACT',
          policyRoute: 'ROUTE_B_VERIFIED_FACT',
          routingReason: dynamicProjects.reason,
          deterministicText: dynamicProjects.answer,
          abstained: false,
          citations,
          language,
          userQuery: originalQuery,
          isGeneralQuery: false,
          planMeta: {
            intent: resolvedIntent,
            confidence: classification.confidence,
            subject: resolvedSubject,
            rewriteReason: `${rewriteReason}|${dynamicProjects.reason}`,
            retrievedIds: dynamicProjects.usedRecordIds,
            contextTokensEstimated: 0,
            droppedHistoryTurns: conversationState.droppedTurnsCount,
            provider: 'deterministic',
            foundationModel: 'd1-inventory',
            deterministicBypass: true,
          },
        };
      }
    } else if (directNamedProjects.length > 0) {
      retrievalQuery = directNamedProjects.map((p) => p.title).join(' ');
    }
  }

  // Authorized SQL-Filtered Knowledge Retrieval
  const engine = new RetrievalEngine(db);
  const hasExplicitSemester = /\bsemester\s+(?:i{1,3}|iv|vi{0,3}|[1-8])\b/i.test(retrievalQuery);
  const isMultiFacetSynthesis =
    resolvedIntent === 'personal_evaluation' ||
    classification.secondaryIntents.length > 0 ||
    classification.asksProjectSelectionOrRanking ||
    classification.mentionsAyushInHumor ||
    classification.isPlatformArchitectureQuestion;
  const retrievalLimit =
    isMultiFacetSynthesis
      ? 8
      : resolvedIntent === 'personal_technical_skills' ||
        resolvedIntent === 'followup_simplify' ||
        (resolvedIntent === 'followup_summarize' && rewritePlan.resolvedTopic === 'technical_skills') ||
        (resolvedIntent === 'followup_comparison' && hasKnownAyushProjectMention(retrievalQuery.toLowerCase())) ||
        (resolvedIntent === 'personal_education' && hasExplicitSemester) ||
        ordinalProjectTarget
        ? 1
        : resolvedIntent === 'personal_projects'
          ? 5
          : 4;

  const retrievalResults = await engine.retrieve({
    query: retrievalQuery,
    visibility: allowedVisibility,
    limit: retrievalLimit,
    intent: resolvedIntent,
    includeMetaRules: classification.explicitMetaRulesRequested,
    explicitSchoolMarksRequested: classification.explicitSchoolMarksRequested,
  });

  // Ensure analytical project selection, evaluation, and project-based humor always have flagship project evidence
  if (
    projectCatalog.length > 0 &&
    (classification.asksProjectSelectionOrRanking ||
      resolvedIntent === 'personal_evaluation' ||
      classification.mentionsAyushInHumor ||
      (resolvedIntent === 'personal_projects' && retrievalResults.length < 3))
  ) {
    const existingIds = new Set(retrievalResults.map((r) => r.record.id));
    const flagshipExtras = projectCatalog
      .filter((p) => p.tier === 'flagship' && !existingIds.has(p.id))
      .slice(0, classification.mentionsAyushInHumor ? 5 : 4);
    for (const p of flagshipExtras) {
      retrievalResults.push({
        record: {
          id: p.id,
          source_id: 'technical_profile',
          heading_path: p.headingPath,
          title: p.title,
          content: p.content,
          category: 'technical',
          visibility: 'public',
          language: 'en',
          content_hash: p.id,
          version: 1,
          status: 'active',
          metadata: {},
          tags: [],
          aliases: [],
        },
        score: 40,
        match_reasons: ['Flagship catalog context supplement'],
      });
    }
  }

  const isPersonalSubject =
    !classification.isPlatformArchitectureQuestion &&
    (resolvedSubject === 'ayush_raj' || classification.parsed.isPersonalQuery);
  const scopeAttr = allowedVisibility.includes('private') ? 'private' : 'public';

  const contextPayload = buildRetrievalContext(originalQuery, retrievalResults, {
    maxTokens: isMultiFacetSynthesis || resolvedIntent === 'personal_projects' ? 1150 : 850,
    isPersonalSubject,
    visibilityScope: scopeAttr,
  });

  // ROUTE D / ROUTE E Helpful Uncertainty — When personal query yields 0 authorized matches
  if (contextPayload.shouldAbstain) {
    const isRestrictedScope = classification.explicitSchoolMarksRequested && !allowedVisibility.includes('private');
    const uncertaintyText = formatHelpfulUncertainty(originalQuery, language, { isRestrictedScope });
    return {
      route: 'ROUTE_D_ABSTENTION',
      policyRoute: 'ROUTE_E_HELPFUL_UNCERTAINTY',
      routingReason: 'zero_authorized_knowledge_match',
      deterministicText: uncertaintyText,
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
        provider: 'deterministic',
        foundationModel: 'rule-engine',
        deterministicBypass: true,
      },
    };
  }

  // ROUTE B — Direct Verified Factual Extraction (Zero LLM Hallucination + < 25ms)
  const directAnswer = ordinalProjectTarget
    ? null
    : tryBuildDirectVerifiedAnswer(effectiveClassification, retrievalResults, language);

  if (directAnswer && directAnswer.matched) {
    const usedSet = new Set(directAnswer.usedRecordIds);
    const matchedResults = retrievalResults.filter((r) => usedSet.has(r.record.id));
    const citations: CitationItem[] = (matchedResults.length > 0 ? matchedResults : retrievalResults).map((r) => ({
      id: r.record.id,
      heading: r.record.heading_path,
      title: r.record.title,
      category: r.record.category,
    }));

    return {
      route: 'ROUTE_B_DIRECT_FACT',
      policyRoute: 'ROUTE_B_VERIFIED_FACT',
      routingReason: directAnswer.reason || 'direct_d1_extraction',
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
        retrievedIds: citations.map((c) => c.id),
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
        provider: 'deterministic',
        foundationModel: 'd1-extractor',
        deterministicBypass: true,
      },
    };
  }

  // ROUTE C (Local Qwen3) or ROUTE D (External Groq Opt-In Public RAG)
  const citations: CitationItem[] = contextPayload.results.map((r) => ({
    id: r.record.id,
    heading: r.record.heading_path,
    title: r.record.title,
    category: r.record.category,
  }));

  const containsPrivateRecord = contextPayload.results.some((r) => r.record.visibility === 'private');
  const containsPrivateContext =
    containsPrivateRecord || classification.explicitSchoolMarksRequested;

  const hasSensitiveHistory =
    containsPrivateContext ||
    projectProgress.hasPrivateHistory ||
    (!isOwnerMode && conversationState.hasPersonalHistory);

  const privacyContext: ExternalPrivacyContext = {
    containsPrivateKnowledge: containsPrivateContext,
    containsApprovedPublicKnowledge: !containsPrivateContext && contextPayload.results.length > 0,
    isOwnerConversation: Boolean(isOwnerMode),
    hasPrivateOrPersonalHistory: hasSensitiveHistory,
    isGeneralConversation: false,
  };

  // Phase 6 Privacy Boundary Safeguard:
  // If Ollama is disabled and external Groq synthesis is blocked (private records or unapproved external policy) or unavailable,
  // NEVER call localhost Ollama or leak private knowledge to Groq—serve direct D1 verified summary + transparent notice instead.
  const groqPolicyCheck = evaluateProviderPrivacyPolicy('groq', privacyContext, effectiveConfig);
  const geminiPolicyCheck = evaluateProviderPrivacyPolicy('gemini', privacyContext, effectiveConfig);
  const workersAiPolicyCheck = evaluateProviderPrivacyPolicy('workers_ai', privacyContext, effectiveConfig);

  const canUseGroqNow =
    effectiveConfig.groqEnabled &&
    effectiveConfig.groqConfigured &&
    effectiveConfig.routingMode !== 'local_only' &&
    groqPolicyCheck.allowed;
  const canUseGeminiNow =
    Boolean(effectiveConfig.additionalProviders?.gemini?.enabled) &&
    effectiveConfig.routingMode !== 'local_only' &&
    effectiveConfig.routingMode !== 'groq_only' &&
    geminiPolicyCheck.allowed;
  const canUseWorkersAiNow =
    Boolean(effectiveConfig.workersAi?.enabled) &&
    effectiveConfig.routingMode !== 'local_only' &&
    effectiveConfig.routingMode !== 'groq_only' &&
    workersAiPolicyCheck.allowed;

  if (!effectiveConfig.ollamaEnabled && !canUseGroqNow && !canUseGeminiNow && !canUseWorkersAiNow) {
    const bulletLines = contextPayload.results
      .slice(0, 3)
      .map((r) => `- **${r.record.title}** (${r.record.heading_path}): ${r.record.content.trim().slice(0, 420)}`);

    const limitationNotice = containsPrivateContext
      ? '*Privacy Boundary Notice: Generative AI synthesis for private records is disabled in cloud-only mode because AyushLM enforces zero third-party external processing of private data without a local runtime.*'
      : !groqPolicyCheck.allowed
        ? `*Policy Notice: External AI synthesis is currently disabled (${groqPolicyCheck.reason}). Showing direct verified Cloudflare D1 knowledge records.*`
        : '*Runtime Notice: Cloud AI generation is currently unavailable; showing direct verified Cloudflare D1 knowledge records.*';

    const deterministicSummary = `${bulletLines.join('\n\n')}\n\n${limitationNotice}`;

    return {
      route: 'ROUTE_B_DIRECT_FACT',
      policyRoute: containsPrivateContext ? 'ROUTE_B_VERIFIED_FACT' : 'ROUTE_E_HELPFUL_UNCERTAINTY',
      routingReason: containsPrivateContext
        ? 'deterministic_private_summary_no_local_runtime'
        : `deterministic_d1_fallback_${groqPolicyCheck.reason}`,
      deterministicText: deterministicSummary,
      abstained: false,
      citations,
      language,
      userQuery: originalQuery,
      isGeneralQuery: false,
      planMeta: {
        intent: resolvedIntent,
        confidence: classification.confidence,
        subject: resolvedSubject,
        rewriteReason,
        retrievedIds: citations.map((c) => c.id),
        contextTokensEstimated: 0,
        droppedHistoryTurns: conversationState.droppedTurnsCount,
        provider: 'deterministic',
        foundationModel: 'd1-privacy-summary',
        deterministicBypass: true,
      },
    };
  }

  const isComplexRagSynthesis =
    classification.detailPreference === 'detailed' ||
    resolvedIntent === 'followup_comparison' ||
    resolvedIntent === 'followup_simplify' ||
    contextPayload.results.length > 1 ||
    language !== 'en';

  const targetPlan = selectMultiProviderExecutionTargets({
    classification: effectiveClassification,
    config: effectiveConfig,
    registry: params.registry,
    privacyContext,
    overrides: { temperature, maxTokens },
    preferGroqForComplexity: isComplexRagSynthesis,
  });

  const policyRoute: CanonicalPolicyRoute =
    targetPlan.primaryTarget.providerId === 'groq'
      ? 'ROUTE_D_EXTERNAL_GROQ_RAG'
      : 'ROUTE_C_LOCAL_PERSONAL_RAG';

  const inferenceMessages = buildGroundedInferenceMessages({
    originalQuery,
    classification: effectiveClassification,
    contextPayload,
    boundedHistory: containsPrivateContext || projectProgress.hasPrivateHistory ? [] : conversationState.boundedHistory,
    isOwnerMode,
  });

  return {
    route: 'ROUTE_C_GROUNDED_RAG',
    policyRoute,
    routingReason: targetPlan.routingReason,
    abstained: false,
    citations,
    inferenceMessages,
    inferenceOptions: targetPlan.primaryTarget.options,
    primaryTarget: targetPlan.primaryTarget,
    fallbackTarget: targetPlan.fallbackTarget,
    externalPrivacyContext: privacyContext,
    language,
    userQuery: originalQuery,
    isGeneralQuery: false,
    planMeta: {
      intent: resolvedIntent,
      confidence: classification.confidence,
      subject: resolvedSubject,
      rewriteReason,
      retrievedIds: citations.map((c) => c.id),
      contextTokensEstimated: contextPayload.tokensEstimated,
      droppedHistoryTurns: conversationState.droppedTurnsCount,
      provider: targetPlan.primaryTarget.providerId,
      foundationModel: targetPlan.primaryTarget.modelId,
      deterministicBypass: false,
    },
  };
}
