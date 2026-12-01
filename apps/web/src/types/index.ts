export type Role = 'user' | 'assistant' | 'system';

export interface Citation {
  id: string;
  title: string;
  category?: string;
  source?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: Role;
  content: string;
  createdAt: number;
  sequence: number;
  status: 'sent' | 'streaming' | 'complete' | 'error';
  citations?: Citation[];
  latencyMs?: number;
  firstTokenMs?: number;
  provider?: string;
  foundationModel?: string;
  policyRoute?: string;
  fallbackOccurred?: boolean;
  interrupted?: boolean;
  tokenCount?: {
    prompt?: number;
    completion?: number;
    total?: number;
  };
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  namespace: 'guest' | 'owner';
  isPinned: boolean;
  model: string;
  isTemporary?: boolean;
}

export interface OwnerUser {
  username: string;
  name: string;
  role: 'owner';
}

export interface AuthState {
  authenticated: boolean;
  user: OwnerUser | null;
  callerType: 'public' | 'owner' | 'apikey';
  scopes: string[];
  isLoading: boolean;
}

export interface KnowledgeRecord {
  id: string;
  source_id: string;
  slug: string;
  title: string;
  content: string;
  category: string;
  access_level: 'public' | 'private' | 'archived';
  version: number;
  created_at: string;
  updated_at: string;
  tags?: string[];
  aliases?: string[];
}

export interface ApiKeyItem {
  id: string;
  client_name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit: number;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface TelemetryOverview {
  total_requests: number;
  requests_24h: number;
  avg_latency_ms: number;
  success_rate: number;
}

export type RoutingMode = 'auto' | 'prefer_gemini' | 'prefer_qwen' | 'prefer_groq' | 'local_only' | 'groq_only';

export interface ProviderMetadataView {
  last_success_at?: number | null;
  last_latency_ms?: number | null;
  day_usage?: {
    dayKey: string;
    requests: number;
    totalTokens: number;
    neuronsUsed?: number;
  } | null;
  remaining_capacity?: {
    requests: number | null;
    tokens: number | null;
    neurons: number | null;
  } | null;
  configured?: boolean;
  eligibility_reason?: string;
  last_error_category?: string;
  availability_checked?: boolean;
  public_knowledge_allowed?: boolean;
  private_data_allowed?: boolean;
  providerId: string;
  displayName: string;
  isExternal?: boolean;
  executionMode?: 'local' | 'remote';
  privacyClassification?: string;
  privacyClass?: string;
  capabilities?: string[];
  implementedCapabilities?: string[];
  defaultModel: string;
  modelIds?: string[];
  availableModels?: string[];
  enabled: boolean;
  healthStatus: 'healthy' | 'degraded' | 'unavailable' | 'unconfigured' | 'disabled';
  lastError?: string;
  rateLimits?: {
    rpm: number;
    rpd: number;
    tpm: number;
    tpd: number;
  };
}

export interface InferenceDashboardData {
  settings: {
    environment?: string;
    routing_mode: RoutingMode;
    fallback_enabled: boolean;
    allow_public_knowledge_external: boolean;
    allow_private_data_external: boolean;
    groq_enabled: boolean;
    groq_configured: boolean;
    groq_key_status: 'configured' | 'not_configured';
    ollama_enabled?: boolean;
    gemini_enabled?: boolean;
    gemini_model?: string;
    gemini_allow_public_knowledge?: boolean;
    workers_ai_enabled?: boolean;
    workers_ai_configured?: boolean;
    workers_ai_model?: string;
    workers_ai_allow_public_knowledge?: boolean;
    workers_ai_daily_neuron_limit?: number;
    groq_model: string;
    groq_advanced_model: string;
    groq_limits: { rpm: number; rpd: number; tpm: number; tpd: number };
    ollama_model: string;
    local_dev_vars_hint: string;
  };
  providers: ProviderMetadataView[];
  usage: {
    dayKey: string;
    groqDayUsage: {
      requests: number;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      remainingDailyRequests: number;
      remainingDailyTokens: number;
      rateLimitHits: number;
    };
    ollamaDayUsage: {
      requests: number;
      totalTokens: number;
    };
    telemetrySummary: {
      totalRequests: number;
      fallbackCount: number;
      deterministicBypassPct: number;
      meanLatencyMs: number;
    };
    byProvider: Array<{
      provider_id: string;
      foundation_model: string;
      requests: number;
      avg_latency_ms: number;
      fallbacks: number;
      total_tokens: number;
    }>;
  };
  privacy_policy: {
    private_knowledge_external_allowed: boolean;
    public_knowledge_external_approved: boolean;
    external_data_retention_note: string;
  };
  voice?: VoiceDiagnosticsView;
}

export interface VoiceStatusResponse {
  enabled: boolean;
  provider: 'gemini';
  model: string;
  eligible: boolean;
  eligibility_reason: string;
  public_knowledge_allowed: boolean;
  knowledge_only: boolean;
  max_session_seconds: number;
  idle_timeout_seconds: number;
  max_concurrent_per_visitor: number;
  disclosure: string;
}

export interface VoiceDiagnosticsView {
  enabled: boolean;
  configured: boolean;
  provider: string;
  model: string;
  live_free_tier_verified?: boolean;
  eligible: boolean;
  eligibility_reason: string;
  availability_checked?: boolean;
  last_success_at?: number | null;
  public_knowledge_allowed: boolean;
  private_data_allowed: boolean;
  knowledge_only: boolean;
  max_session_seconds: number;
  idle_timeout_seconds: number;
  max_concurrent_per_visitor: number;
  max_concurrent_global?: number;
  limits?: { rpm: number; rpd: number; tpm: number; tpd: number };
  effective_limits?: { rpm: number; rpd: number; tpm: number; tpd: number };
  active_sessions: number;
  day_usage: { dayKey: string; requests: number; totalTokens: number } | null;
  last_error_category: string | null;
}
