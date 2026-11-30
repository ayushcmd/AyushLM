export interface VoiceEnvBindings {
  VOICE_ENABLED?: string;
  VOICE_PROVIDER?: string;
  GEMINI_LIVE_MODEL?: string;
  GEMINI_LIVE_FREE_TIER_VERIFIED?: string;
  VOICE_KNOWLEDGE_ONLY?: string;
  VOICE_ALLOW_PUBLIC_KNOWLEDGE?: string;
  VOICE_ALLOW_PRIVATE_DATA?: string;
  VOICE_MAX_SESSION_SECONDS?: string;
  VOICE_IDLE_TIMEOUT_SECONDS?: string;
  VOICE_MAX_CONCURRENT_SESSIONS_PER_VISITOR?: string;
  VOICE_MAX_CONCURRENT_SESSIONS_GLOBAL?: string;
  GEMINI_LIVE_MAX_RPM?: string;
  GEMINI_LIVE_MAX_RPD?: string;
  GEMINI_LIVE_MAX_TPM?: string;
  GEMINI_LIVE_MAX_TPD?: string;
  GEMINI_API_KEY?: string;
  ENVIRONMENT?: string;
}

export interface VoiceQuotaLimits {
  rpm: number;
  rpd: number;
  tpm: number;
  tpd: number;
}

export interface ResolvedVoiceConfig {
  enabled: boolean;
  configured: boolean;
  provider: 'gemini';
  model: string;
  liveFreeTierVerified: boolean;
  eligible: boolean;
  eligibilityReason: string;
  knowledgeOnly: boolean;
  /** Voice-specific public knowledge permission; never falls back to text GEMINI_ALLOW_PUBLIC_KNOWLEDGE. */
  allowPublicKnowledge: boolean;
  /** Always false: private personal records are strictly forbidden in live voice sessions. */
  allowPrivateData: false;
  apiKey?: string;
  maxSessionSeconds: number;
  idleTimeoutSeconds: number;
  maxConcurrentPerVisitor: number;
  maxConcurrentGlobal: number;
  /** Approved application ceilings (before 10% safety headroom). */
  limits: VoiceQuotaLimits;
  /** Effective enforcement ceilings after applying 10% safety headroom. */
  effectiveLimits: VoiceQuotaLimits;
}

export const APPROVED_GEMINI_LIVE_MODEL = 'gemini-3.8-live';

/** Hard upper bounds matching owner-confirmed Free-tier dashboard (65,000 input TPM). */
export const MAX_APPROVED_VOICE_LIMITS: VoiceQuotaLimits = {
  rpm: 6,
  rpd: 100,
  tpm: 50000,
  tpd: 100000,
};

function parseBoolEnv(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined) return fallback;
  const clean = val.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(clean)) return true;
  if (['false', '0', 'no', 'off'].includes(clean)) return false;
  return fallback;
}

function parseBoundedInt(val: string | undefined, fallback: number, min: number, max: number): number {
  if (!val) return fallback;
  const parsed = Number.parseInt(val, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function computeEffectiveVoiceLimits(limits: VoiceQuotaLimits, safetyMarginPct = 10): VoiceQuotaLimits {
  const scale = (100 - safetyMarginPct) / 100;
  return {
    rpm: Math.max(1, Math.floor(limits.rpm * scale)),
    rpd: Math.max(1, Math.floor(limits.rpd * scale)),
    tpm: Math.max(100, Math.floor(limits.tpm * scale)),
    tpd: Math.max(100, Math.floor(limits.tpd * scale)),
  };
}

/**
 * Resolves AyushLM Live Voice configuration with fail-closed privacy,
 * separate Live free-tier verification, and hard-bounded quota ceilings.
 */
export function resolveVoiceConfig(env: VoiceEnvBindings): ResolvedVoiceConfig {
  const rawKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  const apiKey = rawKey.length > 10 && !rawKey.includes('placeholder') ? rawKey : undefined;

  const rawProvider = (env.VOICE_PROVIDER || 'gemini').trim().toLowerCase();
  const provider: 'gemini' = 'gemini';
  const model = (env.GEMINI_LIVE_MODEL || APPROVED_GEMINI_LIVE_MODEL).trim();
  const liveFreeTierVerified = parseBoolEnv(env.GEMINI_LIVE_FREE_TIER_VERIFIED, false);
  const allowPublicKnowledge = parseBoolEnv(env.VOICE_ALLOW_PUBLIC_KNOWLEDGE, false);
  const knowledgeOnly = parseBoolEnv(env.VOICE_KNOWLEDGE_ONLY, true);

  let eligible = true;
  let eligibilityReason = 'validated_configuration';

  if (rawProvider !== 'gemini') {
    eligible = false;
    eligibilityReason = 'unsupported_voice_provider';
  } else if (model !== APPROVED_GEMINI_LIVE_MODEL) {
    eligible = false;
    eligibilityReason = 'unapproved_live_model';
  } else if (!liveFreeTierVerified) {
    eligible = false;
    eligibilityReason = 'live_free_tier_verification_required';
  } else if (!apiKey) {
    eligible = false;
    eligibilityReason = 'gemini_api_key_missing';
  } else if (!allowPublicKnowledge) {
    eligible = false;
    eligibilityReason = 'voice_public_knowledge_authorization_required';
  } else if (!knowledgeOnly) {
    eligible = false;
    eligibilityReason = 'voice_knowledge_only_required';
  }

  const limits: VoiceQuotaLimits = {
    rpm: parseBoundedInt(env.GEMINI_LIVE_MAX_RPM, MAX_APPROVED_VOICE_LIMITS.rpm, 1, MAX_APPROVED_VOICE_LIMITS.rpm),
    rpd: parseBoundedInt(env.GEMINI_LIVE_MAX_RPD, MAX_APPROVED_VOICE_LIMITS.rpd, 1, MAX_APPROVED_VOICE_LIMITS.rpd),
    tpm: parseBoundedInt(env.GEMINI_LIVE_MAX_TPM, MAX_APPROVED_VOICE_LIMITS.tpm, 1000, MAX_APPROVED_VOICE_LIMITS.tpm),
    tpd: parseBoundedInt(env.GEMINI_LIVE_MAX_TPD, MAX_APPROVED_VOICE_LIMITS.tpd, 1000, MAX_APPROVED_VOICE_LIMITS.tpd),
  };

  const enabledRequested = parseBoolEnv(env.VOICE_ENABLED, false);
  const enabled = enabledRequested && eligible;

  return {
    enabled,
    configured: Boolean(apiKey),
    provider,
    model,
    liveFreeTierVerified,
    eligible,
    eligibilityReason,
    knowledgeOnly: true,
    allowPublicKnowledge,
    allowPrivateData: false,
    apiKey,
    maxSessionSeconds: parseBoundedInt(env.VOICE_MAX_SESSION_SECONDS, 300, 30, 300),
    idleTimeoutSeconds: parseBoundedInt(env.VOICE_IDLE_TIMEOUT_SECONDS, 30, 10, 30),
    maxConcurrentPerVisitor: parseBoundedInt(env.VOICE_MAX_CONCURRENT_SESSIONS_PER_VISITOR, 1, 1, 1),
    maxConcurrentGlobal: parseBoundedInt(env.VOICE_MAX_CONCURRENT_SESSIONS_GLOBAL, 1, 1, 1),
    limits,
    effectiveLimits: computeEffectiveVoiceLimits(limits),
  };
}
