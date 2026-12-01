export type ProviderCapability =
  | 'text_generation'
  | 'embeddings'
  | 'speech_to_text'
  | 'text_to_speech'
  | 'vision'
  | 'image_generation'
  | 'search';

export type ProviderExecutionMode = 'local' | 'remote';
export type ProviderPrivacyClass = 'self_hosted_local' | 'external_restricted';
export type ProviderHealthState = 'healthy' | 'degraded' | 'unavailable' | 'unconfigured' | 'disabled';

export interface ProviderRateLimits {
  rpm: number;
  rpd: number;
  tpm: number;
  tpd: number;
}

export interface ProviderCostPolicy {
  tier: 'self_hosted_free' | 'external_free_tier';
  paidUsageEnabled: false; // Explicitly locked false unless owner changes product tier
  budgetSafetyMarginPct: number;
}

export interface ProviderMetadata {
  providerId: 'ollama' | 'groq' | string;
  displayName: string;
  modelIds: string[];
  defaultModel: string;
  capabilities: ProviderCapability[];
  implementedCapabilities: ProviderCapability[];
  enabled: boolean;
  executionMode: ProviderExecutionMode;
  streamingSupported: boolean;
  privacyClassification: ProviderPrivacyClass;
  contextLimitTokens: number;
  maxOutputTokens: number;
  timeoutMs: number;
  healthStatus: ProviderHealthState;
  rateLimits: ProviderRateLimits;
  costPolicy: ProviderCostPolicy;
  neuronBudgetDaily?: number;
  publicKnowledgeApproved?: boolean;
}
