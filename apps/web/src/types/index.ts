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
