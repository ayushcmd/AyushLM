export type RoutingStrategy = 'auto' | 'prefer_qwen' | 'prefer_groq' | 'local_only' | 'groq_only';

export interface InferenceEnvBindings {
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
  groq_model: string;
  groq_advanced_model: string;
  groq_rpm_limit: number;
  groq_rpd_limit: number;
  groq_tpm_limit: number;
  groq_tpd_limit: number;
  updated_at?: string;
}

export interface ResolvedInferenceConfig {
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
  /** Strictly false unless explicitly enabled in BOTH environment and runtime policy (forbidden for V1.0 external providers). */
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
  if (val === 'auto' || val === 'prefer_qwen' || val === 'prefer_groq' || val === 'local_only' || val === 'groq_only') {
    return val;
  }
  return fallback;
}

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
  const envAllowPrivate = parseBoolEnv(env.GROQ_ALLOW_PRIVATE_DATA, false);
  const dbAllowPrivate = dbSettings?.allow_private_external === 1;
  const allowPrivateDataExternal = envAllowPrivate && dbAllowPrivate;

  // Public knowledge external processing can be explicitly approved via env or D1 settings.
  const envPublicSet = env.GROQ_ALLOW_PUBLIC_KNOWLEDGE !== undefined;
  const envAllowPublic = parseBoolEnv(env.GROQ_ALLOW_PUBLIC_KNOWLEDGE, false);
  const allowPublicKnowledgeExternal =
    dbSettings?.allow_public_knowledge_external !== undefined
      ? dbSettings.allow_public_knowledge_external === 1 && (!envPublicSet || envAllowPublic)
      : envAllowPublic;

  const rawRouting = dbSettings?.routing_mode || env.INFERENCE_ROUTING;
  let routingMode = parseRoutingStrategy(rawRouting, ollamaEnabled ? 'auto' : 'groq_only');
  if (!ollamaEnabled && (routingMode === 'prefer_qwen' || routingMode === 'local_only')) {
    routingMode = 'groq_only';
  }

  return {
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
