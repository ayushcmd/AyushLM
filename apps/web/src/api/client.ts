import type {
  KnowledgeRecord,
  ApiKeyItem,
  TelemetryOverview,
  Citation,
  InferenceDashboardData,
  RoutingMode,
  VoiceStatusResponse,
} from '../types';

export interface StreamMetadata {
  route?: string;
  policy_route?: string;
  provider?: string;
  foundation_model?: string;
  routing_reason?: string;
  fallback_occurred?: boolean;
  fallback_reason?: string;
}

export interface ChatStreamOptions {
  messages: { role: string; content: string }[];
  model?: string;
  isOwner?: boolean;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onToken: (token: string) => void;
  onCitations?: (citations: Citation[]) => void;
  onMetadata?: (metadata: StreamMetadata) => void;
  onError?: (error: Error) => void;
  onDone?: () => void;
}

export class AyushLMApiClient {
  private baseUrl: string;
  private publicOnly: boolean;

  constructor(baseUrl?: string, options?: { publicOnly?: boolean }) {
    const envBase = (import.meta as any).env?.VITE_API_BASE_URL;
    const isProdBuild = Boolean((import.meta as any).env?.PROD);
    this.baseUrl = baseUrl ?? (envBase !== undefined ? envBase : isProdBuild ? '/api' : '');
    this.publicOnly = Boolean(options?.publicOnly);
  }

  private assertPrivilegedAllowed(operation: string): void {
    if (this.publicOnly) {
      throw new Error(`Operation '${operation}' is disabled in public-only embedded mode.`);
    }
  }

  /**
   * Real-time streaming chat completion via Server-Sent Events (SSE).
   */
  async streamChat(options: ChatStreamOptions): Promise<void> {
    const {
      messages,
      model = 'ayushlm-v1',
      temperature,
      maxTokens,
      signal,
      onToken,
      onCitations,
      onMetadata,
      onError,
      onDone,
    } = options;

    const endpoint = this.publicOnly
      ? `${this.baseUrl}/v1/public/chat/completions`
      : `${this.baseUrl}/v1/chat/completions`;
    const requestPayload: Record<string, any> = {
      model,
      messages,
      stream: true,
    };
    if (temperature !== undefined) requestPayload.temperature = temperature;
    if (maxTokens !== undefined) requestPayload.max_tokens = maxTokens;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: this.publicOnly ? 'omit' : 'include',
        body: JSON.stringify(requestPayload),
        signal,
      });

      if (!res.ok) {
        let errMessage = `Request failed with status ${res.status}`;
        try {
          const errData = await res.json();
          errMessage = errData.error?.message || errData.error || errData.message || errMessage;
        } catch {
          // ignore json parse error
        }
        throw new Error(errMessage);
      }

      // Check if response returned immediate non-streaming JSON (e.g. deterministic abstention fast-path)
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        const content = json.response || json.message?.content || json.choices?.[0]?.message?.content || json.answer || '';
        if (json.citations && onCitations) {
          onCitations(json.citations);
        } else if (json.ayushlm_metadata?.sources && onCitations) {
          onCitations(json.ayushlm_metadata.sources);
        }
        onToken(content);
        onDone?.();
        return;
      }

      // Read SSE stream
      const reader = res.body?.getReader();
      if (!reader) throw new Error('Response body is null');

      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Retain trailing incomplete line

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;

          const dataStr = trimmed.replace(/^data:\s*/, '');
          if (dataStr === '[DONE]') {
            onDone?.();
            return;
          }

          try {
            const data = JSON.parse(dataStr);
            if (data.error) {
              onError?.(new Error(data.error?.message || 'Response interrupted before completion.'));
              return;
            }
            if (data.ayushlm_metadata && onMetadata) {
              onMetadata(data.ayushlm_metadata);
            }
            // Handle citations payload event
            if (data.citations && onCitations) {
              onCitations(data.citations);
            }
            // Extract token from standard delta or custom stream
            const token = data.choices?.[0]?.delta?.content ?? data.content ?? data.token ?? '';
            if (token) {
              onToken(token);
            }
          } catch {
            // Incomplete JSON chunk, ignore and wait for next
          }
        }
      }

      onDone?.();
    } catch (err: any) {
      if (err.name === 'AbortError') {
        // Stream aborted by user
        onDone?.();
        return;
      }
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  // --- Authentication Endpoints ---

  async login(password: string): Promise<any> {
    this.assertPrivilegedAllowed('login');
    const res = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username: 'ayushcmd', password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (err.message) {
        throw new Error(err.message);
      }
      if (res.status === 401) {
        throw new Error('Authentication failed. Please verify credentials.');
      }
      if (res.status === 405) {
        throw new Error('Server routing error: Method Not Allowed (405). Pages proxy route is misconfigured.');
      }
      if (res.status === 429) {
        throw new Error('Too many failed login attempts. Please wait 15 minutes before retrying.');
      }
      throw new Error(`Authentication error (${res.status} ${res.statusText || 'Server Error'}).`);
    }
    return res.json();
  }

  async logout(): Promise<void> {
    this.assertPrivilegedAllowed('logout');
    await fetch(`${this.baseUrl}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  }

  async getSession(): Promise<{ authenticated: boolean; user: any; scopes: string[] }> {
    if (this.publicOnly) {
      return { authenticated: false, user: null, scopes: ['public:read'] };
    }
    try {
      const res = await fetch(`${this.baseUrl}/auth/session`, {
        method: 'GET',
        credentials: 'include',
      });
      if (res.ok) return res.json();
    } catch {
      // offline or network error
    }
    return { authenticated: false, user: null, scopes: ['public:read'] };
  }

  // --- Studio Administrative Knowledge Endpoints ---

  async getKnowledgePage(params?: {
    category?: string;
    visibility?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    total: number;
    public_total: number;
    private_total: number;
    limit: number;
    offset: number;
    records: KnowledgeRecord[];
  }> {
    this.assertPrivilegedAllowed('getKnowledgePage');
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.visibility) query.set('visibility', params.visibility);
    if (params?.search) query.set('search', params.search);
    if (params?.limit !== undefined) query.set('limit', String(params.limit));
    if (params?.offset !== undefined) query.set('offset', String(params.offset));

    const res = await fetch(`${this.baseUrl}/v1/admin/knowledge?${query.toString()}`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Failed to load knowledge records (${res.status})`);
    const data = await res.json();
    return {
      total: data.total ?? (data.records?.length || 0),
      public_total:
        data.public_total ??
        (data.records ? data.records.filter((r: any) => r.access_level === 'public').length : 0),
      private_total:
        data.private_total ??
        (data.records ? data.records.filter((r: any) => r.access_level === 'private').length : 0),
      limit: data.limit ?? 25,
      offset: data.offset ?? 0,
      records: data.records || [],
    };
  }

  async getKnowledge(params?: {
    category?: string;
    visibility?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<KnowledgeRecord[]> {
    this.assertPrivilegedAllowed('getKnowledge');
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.visibility) query.set('visibility', params.visibility);
    if (params?.search) query.set('search', params.search);
    query.set('limit', String(params?.limit ?? 200));
    if (params?.offset !== undefined) query.set('offset', String(params.offset));

    const res = await fetch(`${this.baseUrl}/v1/admin/knowledge?${query.toString()}`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Failed to load knowledge records (${res.status})`);
    const data = await res.json();
    return data.records || [];
  }

  async createKnowledge(record: Partial<KnowledgeRecord>): Promise<KnowledgeRecord> {
    this.assertPrivilegedAllowed('createKnowledge');
    const res = await fetch(`${this.baseUrl}/v1/admin/knowledge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(record),
    });
    if (!res.ok) throw new Error('Failed to create knowledge record');
    return res.json();
  }

  async updateKnowledge(id: string, record: Partial<KnowledgeRecord>): Promise<KnowledgeRecord> {
    this.assertPrivilegedAllowed('updateKnowledge');
    const res = await fetch(`${this.baseUrl}/v1/admin/knowledge/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(record),
    });
    if (!res.ok) throw new Error('Failed to update knowledge record');
    return res.json();
  }

  async deleteKnowledge(id: string): Promise<void> {
    this.assertPrivilegedAllowed('deleteKnowledge');
    const res = await fetch(`${this.baseUrl}/v1/admin/knowledge/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to archive knowledge record');
  }

  async getKnowledgeSources(): Promise<any[]> {
    this.assertPrivilegedAllowed('getKnowledgeSources');
    const res = await fetch(`${this.baseUrl}/v1/admin/knowledge/sources`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to load knowledge sources');
    const data = await res.json();
    return data.sources || [];
  }

  // --- Studio API Key Endpoints ---

  async getApiKeys(): Promise<ApiKeyItem[]> {
    this.assertPrivilegedAllowed('getApiKeys');
    const res = await fetch(`${this.baseUrl}/v1/admin/api-keys`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to load API keys');
    const data = await res.json();
    return data.api_keys || [];
  }

  async createApiKey(payload: { client_name: string; scopes: string[]; rate_limit?: number }): Promise<any> {
    this.assertPrivilegedAllowed('createApiKey');
    const res = await fetch(`${this.baseUrl}/v1/admin/api-keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to generate API key');
    return res.json();
  }

  async revokeApiKey(id: string): Promise<void> {
    this.assertPrivilegedAllowed('revokeApiKey');
    const res = await fetch(`${this.baseUrl}/v1/admin/api-keys/${id}/revoke`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to revoke API key');
  }

  async rotateApiKey(id: string): Promise<any> {
    this.assertPrivilegedAllowed('rotateApiKey');
    const res = await fetch(`${this.baseUrl}/v1/admin/api-keys/${id}/rotate`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to rotate API key');
    return res.json();
  }

  // --- Studio Analytics & System ---

  async getAnalyticsOverview(): Promise<TelemetryOverview> {
    this.assertPrivilegedAllowed('getAnalyticsOverview');
    const res = await fetch(`${this.baseUrl}/v1/admin/analytics/overview`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to load analytics overview');
    return res.json();
  }

  async getRequestLogs(limit = 50): Promise<any[]> {
    this.assertPrivilegedAllowed('getRequestLogs');
    const res = await fetch(`${this.baseUrl}/v1/admin/analytics/logs?limit=${limit}`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Failed to load telemetry logs');
    const data = await res.json();
    return data.logs || [];
  }

  async getInferenceStatus(): Promise<InferenceDashboardData> {
    this.assertPrivilegedAllowed('getInferenceStatus');
    const res = await fetch(`${this.baseUrl}/v1/admin/inference`, {
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Failed to load inference status (${res.status})`);
    return res.json();
  }

  async updateInferenceSettings(payload: {
    routing_mode?: RoutingMode;
    fallback_enabled?: boolean;
    allow_public_knowledge_external?: boolean;
    groq_enabled?: boolean;
    gemini_enabled?: boolean;
    gemini_allow_public_knowledge?: boolean;
    workers_ai_enabled?: boolean;
    workers_ai_allow_public_knowledge?: boolean;
    groq_model?: string;
    groq_advanced_model?: string;
  }): Promise<any> {
    this.assertPrivilegedAllowed('updateInferenceSettings');
    const res = await fetch(`${this.baseUrl}/v1/admin/inference/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || 'Failed to update inference settings');
    }
    return res.json();
  }

  async getHealth(): Promise<any> {
    const res = await fetch(`${this.baseUrl}/health`);
    if (!res.ok) throw new Error('Service unhealthy');
    return res.json();
  }

  async getVoiceStatus(): Promise<VoiceStatusResponse> {
    const endpoint = this.publicOnly
      ? `${this.baseUrl}/v1/public/voice/status`
      : `${this.baseUrl}/v1/voice/status`;
    const res = await fetch(endpoint, {
      credentials: this.publicOnly ? 'omit' : 'include',
    });
    if (!res.ok) throw new Error(`Failed to load voice status (${res.status})`);
    return res.json();
  }

  getVoiceWsUrl(): string {
    const path = this.publicOnly
      ? `${this.baseUrl}/v1/public/voice/ws`
      : `${this.baseUrl}/v1/voice/ws`;
    if (path.startsWith('ws://') || path.startsWith('wss://')) {
      return path;
    }
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return path.replace(/^http/, 'ws');
    }
    const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = typeof window !== 'undefined' ? window.location.host : 'localhost:5173';
    return `${proto}//${host}${path.startsWith('/') ? path : `/${path}`}`;
  }
}

export const api = new AyushLMApiClient();
export const publicApi = new AyushLMApiClient(undefined, { publicOnly: true });
