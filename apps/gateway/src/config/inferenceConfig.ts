import type { WorkersAiBinding } from '../inference/workersAi.js';

export type RoutingStrategy = 'auto' | 'prefer_gemini' | 'prefer_qwen' | 'prefer_groq' | 'local_only' | 'groq_only';

export interface InferenceEnvBindings {
  AI?: WorkersAiBinding;
  VOICE_ENABLED?: string;
  GEMINI_API_KEY?: string;
  GEMINI_ENABLED?: string;
  GEMINI_MODEL?: string;
  GEMINI_FREE_TIER_VERIFIED?: string;
  GEMINI_ALLOW_PUBLIC_KNOWLEDGE?: string;
  GEMINI_ALLOW_PRIVATE_DATA?: string;
  GEMINI_MAX_RPM?: string;
  GEMINI_MAX_RPD?: string;
  GEMINI_MAX_TPM?: string;
  GEMINI_MAX_TPD?: string;
  WORKERS_AI_ENABLED?: string;
  WORKERS_AI_MODEL?: string;
  WORKERS_AI_ALLOW_PUBLIC_KNOWLEDGE?: string;
  WORKERS_AI_ALLOW_PRIVATE_DATA?: string;
  WORKERS_AI_DAILY_NEURON_LIMIT?: string;
  WORKERS_AI_MAX_RPM?: string;
  WORKERS_AI_MAX_RPD?: string;
  WORKERS_AI_MAX_TPM?: string;
  WORKERS_AI_MAX_TPD?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_ENABLED?: string;
  OPENROUTER_MODEL?: string;
  OPENROUTER_BASE_URL?: string;
  OPENROUTER_ALLOWED_PROVIDERS?: string;
  OPENROUTER_MAX_RPM?: string;
  OPENROUTER_MAX_RPD?: string;
  INFERENCE_COLLABORATION?: string;
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  OLLAMA_ENABLED?: string;
  OLLAMA_BASE_URL?: string;
  OLLAMA_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_ENABLED?: string;
  GROQ_MODEL?: string;
  GROQ_ADVANCED_MODEL?: string;
  GROQ_ALLOW_PRIVATE_DATA?: string;
  GROQ_ALLOW_PUBLIC_KNOWLEDGE?: string;
  INFERENCE_ROUTING?: string;
  INFERENCE_FALLBACK?: string;
  GROQ_RPM_LIMIT?: string;
  GROQ_RPD_LIMIT?: string;
  GROQ_TPM_LIMIT?: string;
  GROQ_TPD_LIMIT?: string;
}

export interface InferenceSettingsRow {
  routing_mode: RoutingStrategy;
  fallback_enabled: number;
  allow_public_knowledge_external: number;
  allow_private_external: number;
  groq_enabled: number;
  ollama_enabled?: number;
  gemini_enabled?: number;
  gemini_allow_public_knowledge?: number;
  workers_ai_enabled?: number;
  workers_ai_allow_public_knowledge?: number;
  workers_ai_daily_neuron_limit?: number;
  groq_model: string;
  groq_advanced_model: string;
  groq_rpm_limit: number;
  groq_rpd_limit: number;
  groq_tpm_limit: number;
  groq_tpd_limit: number;
  updated_at?: string;
}

export interface AdditionalProviderConfig {
  apiKey?: string;
  configured: boolean;
  enabled: boolean;
  model: string;
  eligible: boolean;
  eligibilityReason: string;
  allowedProviders: string[];
  allowPublicKnowledge?: boolean;
  limits: { rpm: number; rpd: number; tpm: number; tpd: number };
}

export interface WorkersAiConfig {
  binding?: WorkersAiBinding;
  configured: boolean;
  enabled: boolean;
  model: string;
  eligible: boolean;
  eligibilityReason: string;
  allowPublicKnowledge: boolean;
  dailyNeuronLimit: number;
  limits: { rpm: number; rpd: number; tpm: number; tpd: number };
}

export interface ResolvedInferenceConfig {
  additionalProviders?: Record<'gemini' | 'openrouter', AdditionalProviderConfig>;
  workersAi?: WorkersAiConfig;
  collaborationEnabled?: boolean;
  isProduction: boolean;
  routingMode: RoutingStrategy;
  fallbackEnabled: boolean;
  ollamaEnabled: boolean;
  ollamaBaseUrl: string;
  ollamaModel: string;
  groqConfigured: boolean;
  groqApiKey?: string;
  groqEnabled: boolean;
  groqModel: string;
  groqAdvancedModel: string;
  /** Strictly false unless explicitly enabled in BOTH environment and runtime policy (forbidden for external private processing). */
  allowPrivateDataExternal: boolean;
  /** Requires explicit owner approval (env binding / D1 settings). */
  allowPublicKnowledgeExternal: boolean;
  groqLimits: {
    rpm: number;
    rpd: number;
    tpm: number;
    tpd: number;
  };
}

function parseBoolEnv(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined) return fallback;
  const clean = val.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(clean)) return true;
  if (['false', '0', 'no', 'off'].includes(clean)) return false;
  return fallback;
}

function parsePositiveInt(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseRoutingStrategy(val: string | undefined, fallback: RoutingStrategy = 'auto'): RoutingStrategy {
  if (
    val === 'auto' ||
    val === 'prefer_gemini' ||
    val === 'prefer_qwen' ||
    val === 'prefer_groq' ||
    val === 'local_only' ||
    val === 'groq_only'
  ) {
    return val;
  }
  return fallback;
}

const APPROVED_GEMINI_MODELS = new Set(['gemini-3.8-flash', 'gemini-3.1-flash-lite']);
const APPROVED_WORKERS_AI_MODELS = new Set(['@cf/zai-org/glm-4.7-flash']);

/**
 * Resolves effective inference configuration from Worker env bindings
 * and D1 owner runtime settings while enforcing strict fail-closed privacy defaults
 * and disabling active Ollama/Qwen dependency when OLLAMA_ENABLED=false or in production.
 */
export function resolveInferenceConfig(
  env: InferenceEnvBindings,
  dbSettings?: Partial<InferenceSettingsRow> | null
): ResolvedInferenceConfig {
  const isProduction = env.ENVIRONMENT === 'production';

  const groqKey =
    typeof env.GROQ_API_KEY === 'string' &&
    env.GROQ_API_KEY.trim().length > 10 &&
    !env.GROQ_API_KEY.includes('placeholder')
      ? env.GROQ_API_KEY.trim()
      : undefined;

  const envGroqEnabled = parseBoolEnv(env.GROQ_ENABLED, Boolean(groqKey));
  const dbGroqEnabled = dbSettings?.groq_enabled !== undefined ? dbSettings.groq_enabled === 1 : true;

  // Ollama/Qwen is strictly disabled in production unless explicitly overridden, and honors OLLAMA_ENABLED=false locally.
  const envOllamaEnabled = parseBoolEnv(env.OLLAMA_ENABLED, !isProduction);
  const dbOllamaEnabled = dbSettings?.ollama_enabled !== undefined ? dbSettings.ollama_enabled === 1 : true;
  const ollamaEnabled = !isProduction && envOllamaEnabled && dbOllamaEnabled;

  // Fail closed: private knowledge external processing remains disabled by default.
  const allowPrivateDataExternal = false; // V2 Phase 1 locks private data off every external provider.

  // Public knowledge external processing can be explicitly approved via env or D1 settings.
  const envPublicSet = env.GROQ_ALLOW_PUBLIC_KNOWLEDGE !== undefined;
  const envAllowPublic = parseBoolEnv(env.GROQ_ALLOW_PUBLIC_KNOWLEDGE, false);
  const allowPublicKnowledgeExternal =
    dbSettings?.allow_public_knowledge_external !== undefined
      ? dbSettings.allow_public_knowledge_external === 1 && (!envPublicSet || envAllowPublic)
      : envAllowPublic;

  const rawRouting = dbSettings?.routing_mode || env.INFERENCE_ROUTING;
  let routingMode = parseRoutingStrategy(rawRouting, 'auto');
  if (!ollamaEnabled && (routingMode === 'prefer_qwen' || routingMode === 'local_only')) {
    routingMode = 'groq_only';
  }

  const additional = (id: 'gemini' | 'openrouter'): AdditionalProviderConfig => {
    const gemini = id === 'gemini';
    const apiKey = gemini ? env.GEMINI_API_KEY : env.OPENROUTER_API_KEY;
    const model = (gemini ? env.GEMINI_MODEL : env.OPENROUTER_MODEL) ||
      (gemini ? 'gemini-3.8-flash' : 'nvidia/nemotron-3-ultra-550b-a55b:free');
    const allowedProviders = (env.OPENROUTER_ALLOWED_PROVIDERS || '').split(',').map(s => s.trim()).filter(Boolean);
    const eligible = gemini
      ? APPROVED_GEMINI_MODELS.has(model) && parseBoolEnv(env.GEMINI_FREE_TIER_VERIFIED, false)
      : model === 'nvidia/nemotron-3-ultra-550b-a55b:free' &&
        (!env.OPENROUTER_BASE_URL || env.OPENROUTER_BASE_URL === 'https://openrouter.ai/api/v1') &&
        allowedProviders.length > 0;
    const dbGeminiEnabled = gemini && dbSettings?.gemini_enabled !== undefined ? dbSettings.gemini_enabled === 1 : true;
    const envGeminiPublic = gemini ? parseBoolEnv(env.GEMINI_ALLOW_PUBLIC_KNOWLEDGE, false) : false;
    const allowPublicKnowledge =
      gemini && dbSettings?.gemini_allow_public_knowledge !== undefined
        ? dbSettings.gemini_allow_public_knowledge === 1 && (env.GEMINI_ALLOW_PUBLIC_KNOWLEDGE === undefined || envGeminiPublic)
        : envGeminiPublic;
    return {
      apiKey, configured: Boolean(apiKey), model, eligible, allowedProviders,
      allowPublicKnowledge,
      enabled: Boolean(apiKey) && eligible && dbGeminiEnabled && parseBoolEnv(gemini ? env.GEMINI_ENABLED : env.OPENROUTER_ENABLED, false),
      eligibilityReason: eligible ? 'validated_configuration' : gemini ? 'free_tier_verification_required_or_model_not_allowed' : 'approved_downstream_provider_and_free_model_required',
      limits: {
        rpm: Math.min(gemini ? 12 : 15, parsePositiveInt(gemini ? env.GEMINI_MAX_RPM : env.OPENROUTER_MAX_RPM, gemini ? 12 : 15)),
        rpd: Math.min(gemini ? 400 : 45, parsePositiveInt(gemini ? env.GEMINI_MAX_RPD : env.OPENROUTER_MAX_RPD, gemini ? 400 : 45)),
        tpm: gemini ? Math.min(200000, parsePositiveInt(env.GEMINI_MAX_TPM, 200000)) : 8000,
        tpd: gemini ? Math.min(100000, parsePositiveInt(env.GEMINI_MAX_TPD, 100000)) : 50000,
      },
    };
  };

  const workersAiModel = (env.WORKERS_AI_MODEL || '@cf/zai-org/glm-4.7-flash').trim();
  const workersAiConfigured = Boolean(env.AI && typeof env.AI.run === 'function');
  const workersAiEligible = APPROVED_WORKERS_AI_MODELS.has(workersAiModel);
  const envWorkersAiEnabled = parseBoolEnv(env.WORKERS_AI_ENABLED, workersAiConfigured);
  const dbWorkersAiEnabled = dbSettings?.workers_ai_enabled !== undefined ? dbSettings.workers_ai_enabled === 1 : true;
  const envWorkersAiPublic = parseBoolEnv(env.WORKERS_AI_ALLOW_PUBLIC_KNOWLEDGE, false);
  const workersAiAllowPublic =
    dbSettings?.workers_ai_allow_public_knowledge !== undefined
      ? dbSettings.workers_ai_allow_public_knowledge === 1 && (env.WORKERS_AI_ALLOW_PUBLIC_KNOWLEDGE === undefined || envWorkersAiPublic)
      : envWorkersAiPublic;
  const workersAiDailyNeuronLimit = Math.min(
    10000,
    dbSettings?.workers_ai_daily_neuron_limit || parsePositiveInt(env.WORKERS_AI_DAILY_NEURON_LIMIT, 10000)
  );

  const workersAi: WorkersAiConfig = {
    binding: env.AI,
    configured: workersAiConfigured,
    enabled: workersAiConfigured && workersAiEligible && envWorkersAiEnabled && dbWorkersAiEnabled,
    model: workersAiModel,
    eligible: workersAiEligible,
    eligibilityReason: !workersAiConfigured
      ? 'workers_ai_binding_missing'
      : workersAiEligible
        ? 'validated_workers_ai_free_tier'
        : 'unapproved_workers_ai_model',
    allowPublicKnowledge: workersAiAllowPublic,
    dailyNeuronLimit: workersAiDailyNeuronLimit,
    limits: {
      rpm: Math.min(120, parsePositiveInt(env.WORKERS_AI_MAX_RPM, 60)),
      rpd: Math.min(2000, parsePositiveInt(env.WORKERS_AI_MAX_RPD, 1000)),
      tpm: Math.min(200000, parsePositiveInt(env.WORKERS_AI_MAX_TPM, 100000)),
      tpd: Math.min(1000000, parsePositiveInt(env.WORKERS_AI_MAX_TPD, 500000)),
    },
  };

  return {
    additionalProviders: { gemini: additional('gemini'), openrouter: additional('openrouter') },
    workersAi,
    collaborationEnabled: parseBoolEnv(env.INFERENCE_COLLABORATION, false),
    isProduction,
    routingMode,
    fallbackEnabled:
      dbSettings?.fallback_enabled !== undefined
        ? dbSettings.fallback_enabled === 1
        : parseBoolEnv(env.INFERENCE_FALLBACK, true),
    ollamaEnabled,
    ollamaBaseUrl: env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    ollamaModel: env.OLLAMA_MODEL || 'ayushlm-v1',
    groqConfigured: Boolean(groqKey),
    groqApiKey: groqKey,
    groqEnabled: Boolean(groqKey) && envGroqEnabled && dbGroqEnabled,
    groqModel: dbSettings?.groq_model || env.GROQ_MODEL || 'openai/gpt-oss-120b',
    groqAdvancedModel: dbSettings?.groq_advanced_model || env.GROQ_ADVANCED_MODEL || 'openai/gpt-oss-120b',
    allowPrivateDataExternal,
    allowPublicKnowledgeExternal,
    groqLimits: {
      rpm: dbSettings?.groq_rpm_limit || parsePositiveInt(env.GROQ_RPM_LIMIT, 30),
      rpd: dbSettings?.groq_rpd_limit || parsePositiveInt(env.GROQ_RPD_LIMIT, 1000),
      tpm: dbSettings?.groq_tpm_limit || parsePositiveInt(env.GROQ_TPM_LIMIT, 8000),
      tpd: dbSettings?.groq_tpd_limit || parsePositiveInt(env.GROQ_TPD_LIMIT, 200000),
    },
  };
}
