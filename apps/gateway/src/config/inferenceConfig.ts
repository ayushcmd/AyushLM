export type RoutingStrategy = 'auto' | 'prefer_qwen' | 'prefer_groq' | 'local_only';

export interface InferenceEnvBindings {
  ENVIRONMENT?: string;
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
  groq_model: string;
  groq_advanced_model: string;
  groq_rpm_limit: number;
  groq_rpd_limit: number;
  groq_tpm_limit: number;
  groq_tpd_limit: number;
  updated_at?: string;
}

export interface ResolvedInferenceConfig {
  routingMode: RoutingStrategy;
  fallbackEnabled: boolean;
  ollamaBaseUrl: string;
  ollamaModel: string;
  groqConfigured: boolean;
  groqApiKey?: string;
  groqEnabled: boolean;
  groqModel: string;
  groqAdvancedModel: string;
  /** Strictly false unless explicitly enabled in BOTH environment and runtime policy (remains forbidden by default for private data). */
  allowPrivateDataExternal: boolean;
  /** Requires BOTH env permission (when set) or owner opt-in in D1 runtime settings; defaults to false. */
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

function parseRoutingStrategy(val: string | undefined): RoutingStrategy {
  if (val === 'auto' || val === 'prefer_qwen' || val === 'prefer_groq' || val === 'local_only') {
    return val;
  }
  return 'auto';
}

/**
 * Resolves effective multi-provider inference configuration from Worker env bindings
 * and D1 owner runtime settings while enforcing strict fail-closed privacy defaults.
 * Never exposes secrets cleanly outside internal provider calls.
 */
export function resolveInferenceConfig(
  env: InferenceEnvBindings,
  dbSettings?: Partial<InferenceSettingsRow> | null
): ResolvedInferenceConfig {
  const groqKey = typeof env.GROQ_API_KEY === 'string' && env.GROQ_API_KEY.trim().length > 10 && !env.GROQ_API_KEY.includes('placeholder')
    ? env.GROQ_API_KEY.trim()
    : undefined;

  const envGroqEnabled = parseBoolEnv(env.GROQ_ENABLED, Boolean(groqKey));
  const dbGroqEnabled = dbSettings?.groq_enabled !== undefined ? dbSettings.groq_enabled === 1 : true;

  // Fail closed: private knowledge external processing requires explicit env override (defaults false)
  // AND cannot be enabled silently via public APIs.
  const envAllowPrivate = parseBoolEnv(env.GROQ_ALLOW_PRIVATE_DATA, false);
  const dbAllowPrivate = dbSettings?.allow_private_external === 1;
  const allowPrivateDataExternal = envAllowPrivate && dbAllowPrivate;

  // Public knowledge external processing defaults to FALSE until owner explicitly enables it in D1 Studio (or env)
  const envPublicSet = env.GROQ_ALLOW_PUBLIC_KNOWLEDGE !== undefined;
  const envAllowPublic = parseBoolEnv(env.GROQ_ALLOW_PUBLIC_KNOWLEDGE, false);
  const allowPublicKnowledgeExternal =
    dbSettings?.allow_public_knowledge_external !== undefined
      ? dbSettings.allow_public_knowledge_external === 1 && (!envPublicSet || envAllowPublic)
      : envAllowPublic;

  return {
    routingMode: parseRoutingStrategy(dbSettings?.routing_mode || env.INFERENCE_ROUTING),
    fallbackEnabled:
      dbSettings?.fallback_enabled !== undefined
        ? dbSettings.fallback_enabled === 1
        : parseBoolEnv(env.INFERENCE_FALLBACK, true),
    ollamaBaseUrl: env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    ollamaModel: env.OLLAMA_MODEL || 'ayushlm-v1',
    groqConfigured: Boolean(groqKey),
    groqApiKey: groqKey,
    groqEnabled: Boolean(groqKey) && envGroqEnabled && dbGroqEnabled,
    groqModel: dbSettings?.groq_model || env.GROQ_MODEL || 'openai/gpt-oss-20b',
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
