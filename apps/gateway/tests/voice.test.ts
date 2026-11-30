import { describe, it, expect, beforeEach, vi } from 'vitest';
import { resolveVoiceConfig } from '../src/config/voiceConfig.js';
import { resolveInferenceConfig } from '../src/config/inferenceConfig.js';
import { executePublicKnowledgeLookup } from '../src/voice/knowledgeTool.js';
import {
  acquireVisitorSlot,
  releaseVisitorSlot,
  resetVoiceSessionsForTests,
  startGeminiLiveRelay,
  getActiveVoiceSessionCount,
  type RelayWebSocket,
} from '../src/voice/sessionManager.js';
import { reserveProviderQuota } from '../src/inference/usage.js';
import app from '../src/index.js';

class MockWebSocket implements RelayWebSocket {
  sent: string[] = [];
  closedWith: { code?: number; reason?: string } | null = null;
  listeners: Record<string, Array<(ev: any) => void>> = {};
  readyState = 1;

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.closedWith = { code, reason };
    this.readyState = 3;
    this.emit('close', { code: code ?? 1000, reason: reason ?? '' });
  }

  addEventListener(type: string, listener: (event: any) => void): void {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(listener);
  }

  emit(type: string, event: any): void {
    for (const fn of this.listeners[type] || []) {
      fn(event);
    }
  }
}

describe('Phase 2 Live Voice Configuration & Privacy Isolation', () => {
  it('keeps voice disabled by default and enforces model/free-tier eligibility', () => {
    const disabled = resolveVoiceConfig({
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      GEMINI_FREE_TIER_VERIFIED: 'true',
    });
    expect(disabled.enabled).toBe(false);
    expect(disabled.allowPrivateData).toBe(false);
    expect(disabled.allowPublicKnowledge).toBe(false);

    const unapprovedModel = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_MODEL: 'gemini-2.5-pro-paid',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      GEMINI_FREE_TIER_VERIFIED: 'true',
    });
    expect(unapprovedModel.enabled).toBe(false);
    expect(unapprovedModel.eligible).toBe(false);
    expect(unapprovedModel.eligibilityReason).toBe('unapproved_live_model');
  });

  it('isolates voice public-knowledge permission from Phase 1 Gemini text permission', () => {
    const env = {
      VOICE_ENABLED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      VOICE_ALLOW_PRIVATE_DATA: 'true', // Must be ignored/forced false
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      GEMINI_FREE_TIER_VERIFIED: 'true',
      GEMINI_ENABLED: 'true',
      GEMINI_MODEL: 'gemini-3.1-flash-lite',
      GEMINI_ALLOW_PUBLIC_KNOWLEDGE: 'false',
    };
    const voice = resolveVoiceConfig(env);
    const text = resolveInferenceConfig(env);

    expect(voice.enabled).toBe(true);
    expect(voice.allowPublicKnowledge).toBe(true);
    expect(voice.allowPrivateData).toBe(false);
    // Phase 1 text config remains strictly isolated
    expect(text.allowPublicKnowledgeExternal).toBe(false);
    expect(text.allowPrivateDataExternal).toBe(false);
  });
});

describe('Phase 2 Controlled Public Knowledge Tool', () => {
  const mockDb = {
    async query<T = any>(sql: string): Promise<T[]> {
      if (sql.includes('FROM knowledge_records')) {
        return [
          {
            id: 'pub-1',
            source_id: 'src-1',
            slug: 'iit-patna',
            heading_path: 'Education > IIT Patna',
            title: 'Education at IIT Patna',
            content: 'Ayush Raj is pursuing B.S. in Computer Science and Data Analytics at IIT Patna.',
            category: 'education',
            visibility: 'public',
            version: 1,
            content_hash: 'h1',
            is_active: 1,
            created_at: '2026-01-01',
            updated_at: '2026-01-01',
          },
          {
            id: 'priv-1',
            source_id: 'src-2',
            slug: 'private-note',
            heading_path: 'Identity > Private',
            title: 'Private Note',
            content: 'Confidential personal phone number and bank details.',
            category: 'identity',
            visibility: 'private',
            version: 1,
            content_hash: 'h2',
            is_active: 1,
            created_at: '2026-01-01',
            updated_at: '2026-01-01',
          },
        ] as T[];
      }
      return [] as T[];
    },
  };

  it('returns only public records and strips private records even if returned by DB', async () => {
    const res = await executePublicKnowledgeLookup(
      mockDb,
      { query: 'IIT Patna education' },
      { allowPublicKnowledge: true }
    );
    expect(res.allowed).toBe(true);
    expect(res.found).toBe(true);
    expect(res.facts).toHaveLength(1);
    expect(res.facts[0].id).toBe('pub-1');
    expect(JSON.stringify(res)).not.toContain('Confidential');
  });

  it('blocks lookup when VOICE_ALLOW_PUBLIC_KNOWLEDGE is false', async () => {
    const res = await executePublicKnowledgeLookup(
      mockDb,
      { query: 'IIT Patna' },
      { allowPublicKnowledge: false }
    );
    expect(res.allowed).toBe(false);
    expect(res.found).toBe(false);
    expect(res.facts).toHaveLength(0);
  });

  it('rejects invalid arguments and SQL injection attempts', async () => {
    const invalid = await executePublicKnowledgeLookup(mockDb, { query: '' }, { allowPublicKnowledge: true });
    expect(invalid.found).toBe(false);

    const sqli = await executePublicKnowledgeLookup(
      mockDb,
      { query: 'SELECT * FROM knowledge_records; DROP TABLE users;--' },
      { allowPublicKnowledge: true }
    );
    expect(sqli.found).toBe(false);
    expect(sqli.note).toContain('Rejected');
  });
});

describe('Phase 2 Voice Quota, Concurrency, Routes & Relay Lifecycle', () => {
  beforeEach(() => {
    resetVoiceSessionsForTests();
  });

  it('fails closed when D1 quota store is unavailable for gemini_live', async () => {
    const res = await reserveProviderQuota(null, {
      providerId: 'gemini_live',
      modelId: 'gemini-3.8-live',
      estimatedInputTokens: 1500,
      estimatedOutputTokens: 500,
      limits: { rpm: 6, rpd: 100, tpm: 100000, tpd: 100000 },
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('quota_store_unavailable');
  });

  it('enforces single concurrent session per visitor and releases on close', () => {
    expect(acquireVisitorSlot('ip:abc', 'sess-1', 1)).toBe(true);
    expect(acquireVisitorSlot('ip:abc', 'sess-2', 1)).toBe(false);
    expect(getActiveVoiceSessionCount()).toBe(1);
    releaseVisitorSlot('ip:abc', 'sess-1');
    expect(getActiveVoiceSessionCount()).toBe(0);
    expect(acquireVisitorSlot('ip:abc', 'sess-2', 1)).toBe(true);
  });

  it('exposes /v1/voice/status safely and rejects disabled /v1/voice/ws with 503', async () => {
    const mockD1 = {
      prepare: () => ({
        bind: () => ({
          all: async () => ({ results: [{ count: 1, oldest: Date.now() }] }),
          run: async () => ({ success: true }),
        }),
        all: async () => ({ results: [{ count: 1, oldest: Date.now() }] }),
        run: async () => ({ success: true }),
      }),
      batch: async (stmts: any[]) => stmts.map(() => ({ results: [{ count: 1, oldest: Date.now() }] })),
    } as unknown as D1Database;

    const env = {
      DB: mockD1,
      ENVIRONMENT: 'development',
      VOICE_ENABLED: 'false',
      GEMINI_API_KEY: 'AIzaSecretKeyShouldNeverLeak12345',
      GEMINI_FREE_TIER_VERIFIED: 'true',
    };

    const execCtx = { waitUntil: () => {}, passThroughOnException: () => {} } as any;
    const statusRes = await app.request('/v1/voice/status', {}, env as any, execCtx);
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as Record<string, any>;
    expect(statusBody.enabled).toBe(false);
    expect(statusBody.model).toBe('gemini-3.8-live');
    expect(JSON.stringify(statusBody)).not.toContain('AIzaSecretKeyShouldNeverLeak12345');

    const wsRes = await app.request('/v1/voice/ws', {}, env as any, execCtx);
    expect(wsRes.status).toBe(503);
  });

  it('relays setup, tool calls, interruptions, and enforces idle/max timers with cleanup', async () => {
    vi.useFakeTimers();
    const client = new MockWebSocket();
    const upstream = new MockWebSocket();

    const voiceConfig = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      GEMINI_FREE_TIER_VERIFIED: 'true',
      VOICE_MAX_SESSION_SECONDS: '120',
      VOICE_IDLE_TIMEOUT_SECONDS: '15',
    });

    acquireVisitorSlot('ip:visitor1', 'sess-relay', 1);
    const relay = startGeminiLiveRelay({
      sessionId: 'sess-relay',
      visitorKey: 'ip:visitor1',
      clientSocket: client,
      config: voiceConfig,
      db: {
        async query() {
          return [];
        },
      },
      createUpstreamSocket: () => upstream,
    });

    // Upstream opens -> setup frame sent
    upstream.emit('open', {});
    expect(upstream.sent).toHaveLength(1);
    const setupMsg = JSON.parse(upstream.sent[0]);
    expect(setupMsg.setup.model).toBe('models/gemini-3.8-live');
    expect(setupMsg.setup.tools[0].functionDeclarations[0].name).toBe('lookup_public_knowledge');

    // Upstream setupComplete -> client session_ready
    upstream.emit('message', { data: JSON.stringify({ setupComplete: {} }) });
    await vi.advanceTimersByTimeAsync(10);
    expect(client.sent.some((s) => JSON.parse(s).type === 'session_ready')).toBe(true);

    // Unsupported tool call rejected safely
    upstream.emit('message', {
      data: JSON.stringify({
        toolCall: { functionCalls: [{ id: 'c1', name: 'exec_sql', args: { sql: 'SELECT 1' } }] },
      }),
    });
    await vi.advanceTimersByTimeAsync(10);
    const toolResp = JSON.parse(upstream.sent[upstream.sent.length - 1]);
    expect(toolResp.toolResponse.functionResponses[0].response.output.allowed).toBe(false);

    // Interruption event forwarded to client
    upstream.emit('message', {
      data: JSON.stringify({ serverContent: { interrupted: true } }),
    });
    await vi.advanceTimersByTimeAsync(10);
    expect(client.sent.some((s) => JSON.parse(s).type === 'interrupted')).toBe(true);

    // Oversized audio payload rejected
    client.emit('message', {
      data: JSON.stringify({ type: 'audio', data: 'A'.repeat(70000) }),
    });
    await vi.advanceTimersByTimeAsync(10);
    expect(client.sent.some((s) => JSON.parse(s).code === 'invalid_audio_chunk')).toBe(true);

    // Idle timeout closes session and frees concurrency slot
    await vi.advanceTimersByTimeAsync(15500);
    expect(getActiveVoiceSessionCount()).toBe(0);
    expect(client.sent.some((s) => JSON.parse(s).type === 'session_ended' && JSON.parse(s).reason === 'idle_timeout')).toBe(true);
    relay.close();
    vi.useRealTimers();
  });
});
