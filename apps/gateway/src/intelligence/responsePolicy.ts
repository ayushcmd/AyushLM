import type { SupportedLanguage } from '../identity/config.js';
import type { InferenceOptions } from '../inference/provider.js';
import type { IntentClassification } from './intent.js';

export type CanonicalPolicyRoute =
  | 'ROUTE_A_DETERMINISTIC_FAST_PATH'
  | 'ROUTE_B_VERIFIED_FACT'
  | 'ROUTE_C_LOCAL_PERSONAL_RAG'
  | 'ROUTE_D_EXTERNAL_GROQ_RAG'
  | 'ROUTE_E_HELPFUL_UNCERTAINTY'
  | 'ROUTE_F_GENERAL_CONVERSATION';

export type ResponseDepthBudget = 'one_sentence' | 'concise' | 'default' | 'detailed' | 'inventory';

export function resolveDepthBudget(classification: IntentClassification): ResponseDepthBudget {
  if (classification.hasFormattingConstraint) return 'one_sentence';
  if (classification.detailPreference === 'concise') return 'concise';
  if (classification.detailPreference === 'detailed') return 'detailed';
  if (classification.intent === 'personal_projects') return 'inventory';
  return 'default';
}

/**
 * Computes provider-aware inference options tailored cleanly to Gemini 3.8 Flash,
 * Groq GPT-OSS 120B, Cloudflare Workers AI GLM 4.7 Flash, or local Ollama.
 */
export function selectAdaptiveInferenceOptions(params: {
  providerId: 'ollama' | 'groq' | 'gemini' | 'workers_ai';
  modelId: string;
  classification: IntentClassification;
  overrides?: { temperature?: number; maxTokens?: number };
}): InferenceOptions {
  const { providerId, modelId, classification, overrides } = params;
  const budget = resolveDepthBudget(classification);
  const isGeneral =
    (classification.intent === 'general_non_personal' ||
      classification.intent === 'casual_chat' ||
      classification.intent === 'creative_hypothetical' ||
      classification.intent === 'humor_request') &&
    classification.subject === 'general';

  if (providerId === 'groq' || providerId === 'gemini' || providerId === 'workers_ai') {
    const tokenBudgetByTier: Record<ResponseDepthBudget, number> = {
      one_sentence: 220,
      concise: 480,
      default: isGeneral ? 1800 : 1500,
      detailed: 2400,
      inventory: 1800,
    };

    const tempDefault =
      classification.intent === 'creative_hypothetical' || classification.intent === 'humor_request'
        ? 0.72
        : classification.intent === 'casual_chat'
          ? 0.6
          : isGeneral
            ? 0.45
            : 0.3;

    const needsMediumReasoning =
      budget === 'detailed' ||
      classification.intent === 'personal_evaluation' ||
      classification.asksProjectSelectionOrRanking ||
      /\b(code|python|typescript|compare|table|explain|attention|architecture|why)\b/i.test(
        classification.parsed.normalized
      );

    return {
      model: modelId,
      temperature: overrides?.temperature ?? tempDefault,
      top_p: 0.92,
      maxTokens: overrides?.maxTokens ? Math.min(overrides.maxTokens, 4096) : tokenBudgetByTier[budget],
      reasoningEffort: needsMediumReasoning && isGeneral ? 'medium' : 'low',
    };
  }

  // Local Qwen3 0.6B (`ayushlm-v1`) tuned budget keeping think:false for speed and zero gibberish
  const localTokenMap: Record<ResponseDepthBudget, number> = {
    one_sentence: 88,
    concise: 112,
    default: isGeneral ? 240 : 168,
    detailed: 320,
    inventory: 280,
  };

  const localTemp =
    classification.intent === 'creative_hypothetical' || classification.intent === 'humor_request'
      ? 0.5
      : isGeneral
        ? 0.35
        : 0.2;

  return {
    model: modelId || 'ayushlm-v1',
    think: false,
    contextLength: 2048,
    temperature: overrides?.temperature ?? localTemp,
    top_k: 20,
    top_p: 0.9,
    repeat_penalty: 1.1,
    maxTokens: overrides?.maxTokens ? Math.min(overrides.maxTokens, 512) : localTokenMap[budget],
  };
}

/**
 * Generates contextual, natural Helpful Uncertainty responses for unknown or unauthorized
 * personal facts about Ayush Raj instead of robotic rigid refusals.
 */
export function formatHelpfulUncertainty(rawQuery: string, language: SupportedLanguage, options?: { isRestrictedScope?: boolean }): string {
  const qLower = rawQuery.toLowerCase();
  const isSchoolMarks = /\b(10th|12th|school|board marks|cbse|percentage)\b/i.test(qLower);

  if (options?.isRestrictedScope || isSchoolMarks) {
    switch (language) {
      case 'hi':
        return 'आयुष राज के यह विवरण वर्तमान पब्लिक स्कोप में उपलब्ध नहीं हैं (केवल अधिकृत ओनर मोड में ही साझा किए जा सकते हैं)। आप उनकी IIT पटना शिक्षा, तकनीकी कौशल या पब्लिक प्रोजेक्ट्स के बारे में पूछ सकते हैं!';
      case 'hinglish':
        return 'Ayush Raj ki yeh details public scope mein restricted hain aur sirf Owner access mein dikhti hain. Main aapko unki IIT Patna degree, technical skills, ya portfolio projects ke baare mein zaroor bata sakta hoon!';
      default:
        return "Those specific details are not available in public scope and are restricted to authorized owner access. I'd be happy to share Ayush Raj's documented education at IIT Patna, technical skills, or public software and AI projects instead!";
    }
  }

  switch (language) {
    case 'hi':
      return 'आयुष राज के बारे में यह जानकारी अभी उनके सत्यापित ज्ञान संग्रह में दर्ज नहीं है, इसलिए मैं अनुमान नहीं लगाऊँगा। आप उनकी शिक्षा, तकनीकी कौशल, इंटर्नशिप या प्रोजेक्ट्स के बारे में पूछ सकते हैं!';
    case 'hinglish':
      return 'Is specific sawaal ki verified jaankari abhi Ayush Raj ke documented profile mein nahi hai, isliye main galat andaaza nahi lagaunga. Agar aap chahein to unke projects, IIT Patna courses, skills ya music taste ke baare mein pooch sakte hain!';
    default:
      return "I don't have verified information about that particular detail in Ayush Raj's documented profile, so I don't want to guess. Feel free to ask about his IIT Patna studies, software/AI projects, internship experience, technical stack, or creative interests!";
  }
}
