import { describe, it, expect, beforeEach, vi } from 'vitest';
import { resolveVoiceConfig } from '../src/config/voiceConfig.js';
import { resolveInferenceConfig } from '../src/config/inferenceConfig.js';
import { executePublicKnowledgeLookup } from '../src/voice/knowledgeTool.js';
import {
  acquireSharedVoiceLease,
  releaseSharedVoiceLease,
  renewSharedVoiceLease,
  getSharedActiveVoiceSessionCount,
} from '../src/voice/concurrency.js';
import {
  resetVoiceSessionsForTests,
  startGeminiLiveRelay,
  getActiveVoiceSessionCount,
  computePcm16Rms,
  decodeStrictBase64,
  type RelayWebSocket,
} from '../src/voice/sessionManager.js';
import {
  reserveProviderQuota,
  reserveAdditionalVoiceTokens,
  reconcileVoiceWindowReservations,
} from '../src/inference/usage.js';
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
    if (this.readyState === 3) return;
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

/** Stateful in-memory counter store simulating D1 `provider_usage_counters` across independent instances. */
function createStatefulCounterDb() {
  const rows = new Map<
    string,
    {
      id: string;
      provider_id: string;
      model_id: string;
      window_type: string;
      window_key: string;
      request_count: number;
      input_tokens: number;
      output_tokens: number;
      total_tokens: number;
      rate_limit_hits: number;
      fallback_count: number;
      error_count: number;
    }
  >();

  return {
    rows,
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      if (sql.startsWith('INSERT OR IGNORE INTO provider_usage_counters')) {
        const [id] = params;
        if (!rows.has(id)) {
          const isLock = sql.includes("'gemini_live_lock'");
          rows.set(id, {
            id,
            provider_id: isLock ? 'gemini_live_lock' : params[1] || 'gemini_live',
            model_id: isLock ? '' : 'all',
            window_type: isLock ? 'minute' : sql.includes("'day'") ? 'day' : 'minute',
            window_key: isLock ? '0' : params[2] || params[1] || '',
            request_count: 0,
            input_tokens: 0,
            output_tokens: 0,
            total_tokens: 0,
            rate_limit_hits: 0,
            fallback_count: 0,
            error_count: 0,
          });
        }
        return [] as T[];
      }

      if (sql.includes('UPDATE provider_usage_counters SET request_count = 1')) {
        const [sessionId, expiresAt, lockId, nowMs] = params;
        const row = rows.get(lockId);
        if (row && (row.request_count === 0 || Number(row.window_key) <= nowMs)) {
          row.request_count = 1;
          row.model_id = sessionId;
          row.window_key = expiresAt;
          return [{ id: lockId }] as T[];
        }
        return [] as T[];
      }

      if (sql.includes('UPDATE provider_usage_counters SET window_key = ?')) {
        const [expiresAt, gId, vId, sessionId, nowMs] = params;
        const updated: any[] = [];
        for (const id of [gId, vId]) {
          const row = rows.get(id);
          if (row && row.model_id === sessionId && row.request_count === 1 && Number(row.window_key) > nowMs) {
            row.window_key = expiresAt;
            updated.push({ id });
          }
        }
        return updated as T[];
      }

      if (sql.includes('UPDATE provider_usage_counters SET request_count = 0')) {
        if (params.length === 2) {
          const [id, sessionId] = params;
          const row = rows.get(id);
          if (row && row.model_id === sessionId) {
            row.request_count = 0;
            row.model_id = '';
            row.window_key = '0';
          }
        } else {
          const [gId, vId, sessionId] = params;
          for (const id of [gId, vId]) {
            const row = rows.get(id);
            if (row && row.model_id === sessionId) {
              row.request_count = 0;
              row.model_id = '';
              row.window_key = '0';
            }
          }
        }
        return [] as T[];
      }

      if (sql.startsWith('SELECT COUNT(*) as count FROM provider_usage_counters')) {
        const [id, nowMs] = params;
        const row = rows.get(id);
        const active = row && row.request_count === 1 && Number(row.window_key) > nowMs ? 1 : 0;
        return [{ count: active }] as T[];
      }

      if (sql.startsWith('SELECT id, window_type, request_count, total_tokens FROM provider_usage_counters')) {
        const result: any[] = [];
        for (const id of params) {
          const r = rows.get(id);
          if (r) result.push(r);
        }
        return result as T[];
      }

      if (sql.includes('SET request_count = request_count + 1')) {
        const [est, id, maxReq, , maxTok] = params;
        const row = rows.get(id);
        if (row && row.request_count < maxReq && row.total_tokens + est <= maxTok) {
          row.request_count += 1;
          row.total_tokens += est;
          return [{ id }] as T[];
        }
        return [] as T[];
      }

      if (sql.includes('SET total_tokens = total_tokens + ?')) {
        const [tokens, id, , maxTok] = params;
        const row = rows.get(id);
        if (row && row.total_tokens + tokens <= maxTok) {
          row.total_tokens += tokens;
          return [{ id }] as T[];
        }
        return [] as T[];
      }

      if (sql.includes('SET total_tokens = MAX(0, total_tokens - ?)')) {
        const [tokens, id] = params;
        const row = rows.get(id);
        if (row) row.total_tokens = Math.max(0, row.total_tokens - tokens);
        return [] as T[];
      }

      if (sql.includes('SET input_tokens = input_tokens + ?')) {
        if (params.length === 6) {
          const [inTok, outTok, delta, rl, err, id] = params;
          const row = rows.get(id);
          if (row) {
            row.input_tokens += inTok;
            row.output_tokens += outTok;
            row.total_tokens = Math.max(0, row.total_tokens + delta);
            row.rate_limit_hits += rl;
            row.error_count += err;
          }
        } else {
          const [inTok, outTok, delta, rl, fb, err, id] = params;
          const row = rows.get(id);
          if (row) {
            row.input_tokens += inTok;
            row.output_tokens += outTok;
            row.total_tokens = Math.max(0, row.total_tokens + delta);
            row.rate_limit_hits += rl;
            row.fallback_count += fb;
            row.error_count += err;
          }
        }
        return [] as T[];
      }

      return [] as T[];
    },
  };
}

function makePcm16Base64(amplitude: number, sampleCount = 1600): string {
  const buf = new ArrayBuffer(sampleCount * 2);
  const view = new DataView(buf);
  for (let i = 0; i < sampleCount; i++) {
    const val = Math.round(Math.sin(i * 0.2) * amplitude * 32767);
    view.setInt16(i * 2, val, true);
  }
  return Buffer.from(buf).toString('base64');
}

describe('Phase 2 Hardening: Live Eligibility, Ceilings & Privacy Isolation', () => {
  it('requires GEMINI_LIVE_FREE_TIER_VERIFIED independently of Phase 1 GEMINI_FREE_TIER_VERIFIED', () => {
    const missingLiveFlag = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      // Phase 1 text flag alone must NOT enable Live Voice:
      GEMINI_FREE_TIER_VERIFIED: 'true',
    } as any);
    expect(missingLiveFlag.enabled).toBe(false);
    expect(missingLiveFlag.eligible).toBe(false);
    expect(missingLiveFlag.eligibilityReason).toBe('live_free_tier_verification_required');
  });

  it('clamps quota overrides to approved ceilings and computes 10% headroom effective limits', () => {
    const cfg = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      GEMINI_LIVE_MAX_RPM: '99',
      GEMINI_LIVE_MAX_RPD: '999',
      GEMINI_LIVE_MAX_TPM: '200000',
      GEMINI_LIVE_MAX_TPD: '500000',
      VOICE_MAX_SESSION_SECONDS: '900',
      VOICE_IDLE_TIMEOUT_SECONDS: '120',
    });
    expect(cfg.limits).toEqual({ rpm: 6, rpd: 100, tpm: 50000, tpd: 100000 });
    expect(cfg.effectiveLimits).toEqual({ rpm: 5, rpd: 90, tpm: 45000, tpd: 90000 });
    expect(cfg.maxSessionSeconds).toBe(300);
    expect(cfg.idleTimeoutSeconds).toBe(30);
  });

  it('isolates voice public-knowledge permission from Phase 1 Gemini text permission', () => {
    const env = {
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      VOICE_ALLOW_PRIVATE_DATA: 'true', // Forced false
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
    expect(text.allowPublicKnowledgeExternal).toBe(false);
    expect(text.allowPrivateDataExternal).toBe(false);
  });
});

describe('Phase 2 Hardening: Shared D1 Concurrency Leases & Ongoing Token Budgets', () => {
  it('enforces shared global=1 and visitor=1 across independent instances, handles lease expiry, and blocks stale release', async () => {
    const sharedDb = createStatefulCounterDb();
    const t0 = 1_700_000_000_000;

    // Session 1 acquires global + visitor A
    const l1 = await acquireSharedVoiceLease(sharedDb, {
      visitorKey: 'ip:visitorA',
      sessionId: 'sess-1',
      leaseDurationMs: 30000,
      nowMs: t0,
    });
    expect(l1.acquired).toBe(true);
    expect(await getSharedActiveVoiceSessionCount(sharedDb, t0 + 1000)).toBe(1);

    // Simultaneous Visitor B is blocked by global=1
    const l2 = await acquireSharedVoiceLease(sharedDb, {
      visitorKey: 'ip:visitorB',
      sessionId: 'sess-2',
      leaseDurationMs: 30000,
      nowMs: t0 + 1000,
    });
    expect(l2.acquired).toBe(false);
    expect(l2.reason).toBe('global_session_limit');

    // Lease expires after 30s -> Visitor B recovers cleanly
    const l3 = await acquireSharedVoiceLease(sharedDb, {
      visitorKey: 'ip:visitorB',
      sessionId: 'sess-3',
      leaseDurationMs: 30000,
      nowMs: t0 + 35000,
    });
    expect(l3.acquired).toBe(true);

    // Stale Session 1 tries to release -> must NOT release Session 3's lock!
    await releaseSharedVoiceLease(sharedDb, { visitorKey: 'ip:visitorB', sessionId: 'sess-1' });
    expect(await getSharedActiveVoiceSessionCount(sharedDb, t0 + 36000)).toBe(1);

    // Session 3 renews and then properly releases
    expect(await renewSharedVoiceLease(sharedDb, { visitorKey: 'ip:visitorB', sessionId: 'sess-3', nowMs: t0 + 37000 })).toBe(true);
    await releaseSharedVoiceLease(sharedDb, { visitorKey: 'ip:visitorB', sessionId: 'sess-3' });
    expect(await getSharedActiveVoiceSessionCount(sharedDb, t0 + 38000)).toBe(0);
  });

  it('fails closed when shared concurrency or quota store is unavailable', async () => {
    const lease = await acquireSharedVoiceLease(null, { visitorKey: 'ip:a', sessionId: 's1' });
    expect(lease.acquired).toBe(false);
    expect(lease.reason).toBe('shared_concurrency_store_unavailable');

    const quota = await reserveProviderQuota(null, {
      providerId: 'gemini_live',
      modelId: 'gemini-3.8-live',
      estimatedInputTokens: 1500,
      estimatedOutputTokens: 500,
      limits: { rpm: 6, rpd: 100, tpm: 50000, tpd: 100000 },
    });
    expect(quota.allowed).toBe(false);
    expect(quota.reason).toBe('quota_store_unavailable');
  });

  it('enforces ongoing token reservations across minute-window transitions without exceeding 45k effective TPM', async () => {
    const db = createStatefulCounterDb();
    const min1 = new Date('2026-11-30T10:00:00Z');
    const min2 = new Date('2026-11-30T10:01:05Z');

    const init = await reserveProviderQuota(db, {
      providerId: 'gemini_live',
      modelId: 'gemini-3.8-live',
      estimatedInputTokens: 1500,
      estimatedOutputTokens: 500,
      limits: { rpm: 6, rpd: 100, tpm: 50000, tpd: 100000 },
      now: min1,
    });
    expect(init.allowed).toBe(true);

    // Reserve 43,000 more in min1 -> total 45,000 (allowed)
    const add1 = await reserveAdditionalVoiceTokens(db, {
      additionalTokens: 43000,
      limits: { tpm: 50000, tpd: 100000 },
      now: min1,
    });
    expect(add1.allowed).toBe(true);

    // 1 more token in min1 exceeds 45,000 effective TPM -> blocked
    const overMin1 = await reserveAdditionalVoiceTokens(db, {
      additionalTokens: 1,
      limits: { tpm: 50000, tpd: 100000 },
      now: min1,
    });
    expect(overMin1.allowed).toBe(false);
    expect(overMin1.reason).toBe('minute_token_budget_exhausted');

    // In min2, minute window resets and allows reservation up to 90,000 effective TPD
    const inMin2 = await reserveAdditionalVoiceTokens(db, {
      additionalTokens: 1000,
      limits: { tpm: 50000, tpd: 100000 },
      now: min2,
    });
    expect(inMin2.allowed).toBe(true);
  });
});

describe('Phase 2 Hardening: Controlled Public Knowledge Tool & Route Guards', () => {
  it('returns only public records and rejects invalid/SQLi arguments', async () => {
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
              content: 'Confidential personal phone number.',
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

    const res = await executePublicKnowledgeLookup(mockDb, { query: 'IIT Patna' }, { allowPublicKnowledge: true });
    expect(res.found).toBe(true);
    expect(res.facts).toHaveLength(1);
    expect(res.facts[0].id).toBe('pub-1');

    const sqli = await executePublicKnowledgeLookup(
      mockDb,
      { query: 'SELECT * FROM knowledge_records; DROP TABLE users;--' },
      { allowPublicKnowledge: true }
    );
    expect(sqli.found).toBe(false);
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
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
    };

    const execCtx = { waitUntil: () => {}, passThroughOnException: () => {} } as any;
    const statusRes = await app.request('/v1/voice/status', {}, env as any, execCtx);
    expect(statusRes.status).toBe(200);
    const body = (await statusRes.json()) as Record<string, any>;
    expect(body.enabled).toBe(false);
    expect(body.disclosure).toContain('Google Gemini Free Tier');
    expect(JSON.stringify(body)).not.toContain('AIzaSecretKeyShouldNeverLeak12345');

    const wsRes = await app.request('/v1/voice/ws', {}, env as any, execCtx);
    expect(wsRes.status).toBe(503);
  });
});

describe('Phase 2 Hardening: Audio Throughput, Silence Inactivity & Relay Lifecycle', () => {
  beforeEach(() => {
    resetVoiceSessionsForTests();
  });

  it('validates strict base64 & PCM alignment, and terminates on audio throughput abuse', async () => {
    vi.useFakeTimers();
    const db = createStatefulCounterDb();
    const client = new MockWebSocket();
    const upstream = new MockWebSocket();

    const cfg = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
    });

    await acquireSharedVoiceLease(db, { visitorKey: 'ip:v1', sessionId: 's-rate' });
    const relay = startGeminiLiveRelay({
      sessionId: 's-rate',
      visitorKey: 'ip:v1',
      clientSocket: client,
      config: cfg,
      db,
      createUpstreamSocket: () => upstream,
    });

    upstream.emit('open', {});
    upstream.emit('message', { data: JSON.stringify({ setupComplete: {} }) });
    await vi.advanceTimersByTimeAsync(10);

    // Reject synthetic text on public session
    client.emit('message', { data: JSON.stringify({ type: 'text', text: 'bypass' }) });
    await vi.advanceTimersByTimeAsync(10);
    expect(client.sent.some((s) => JSON.parse(s).code === 'unsupported_message_type')).toBe(true);

    // Reject malformed base64 & odd-byte PCM alignment
    client.emit('message', { data: JSON.stringify({ type: 'audio', data: '!!!bad_base64!!!' }) });
    client.emit('message', { data: JSON.stringify({ type: 'audio', data: Buffer.from([1, 2, 3]).toString('base64') }) });
    await vi.advanceTimersByTimeAsync(10);
    expect(client.sent.filter((s) => JSON.parse(s).code === 'invalid_audio_chunk').length).toBe(2);

    // Exceed 240KB / 5s aggregate audio throughput (send 18 x 16KB = 288KB at once)
    const maxChunk = makePcm16Base64(0.1, 8000); // 16,000 bytes
    for (let i = 0; i < 18; i++) {
      client.emit('message', { data: JSON.stringify({ type: 'audio', data: maxChunk }) });
    }
    await vi.advanceTimersByTimeAsync(10);
    expect(client.sent.some((s) => JSON.parse(s).code === 'audio_rate_exceeded')).toBe(true);
    expect(getActiveVoiceSessionCount()).toBe(0);
    relay.close();
    vi.useRealTimers();
  });

  it('does NOT reset 30s idle timeout on continuous silent audio, but DOES reset on speech energy', async () => {
    vi.useFakeTimers();
    const db = createStatefulCounterDb();
    const client = new MockWebSocket();
    const upstream = new MockWebSocket();

    const cfg = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
      VOICE_IDLE_TIMEOUT_SECONDS: '30',
    });

    await acquireSharedVoiceLease(db, { visitorKey: 'ip:v2', sessionId: 's-idle' });
    startGeminiLiveRelay({
      sessionId: 's-idle',
      visitorKey: 'ip:v2',
      clientSocket: client,
      config: cfg,
      db,
      createUpstreamSocket: () => upstream,
    });

    upstream.emit('open', {});
    upstream.emit('message', { data: JSON.stringify({ setupComplete: {} }) });
    await vi.advanceTimersByTimeAsync(10);

    // Verify RMS helper distinguishes silence vs speech
    const silentB64 = makePcm16Base64(0.001, 1600);
    const speechB64 = makePcm16Base64(0.2, 1600);
    expect(computePcm16Rms(decodeStrictBase64(silentB64)!)).toBeLessThan(0.012);
    expect(computePcm16Rms(decodeStrictBase64(speechB64)!)).toBeGreaterThan(0.012);

    // At 15s, send speech -> resets 30s idle timer (now expires at 45s)
    await vi.advanceTimersByTimeAsync(15000);
    client.emit('message', { data: JSON.stringify({ type: 'audio', data: speechB64 }) });
    await vi.advanceTimersByTimeAsync(10);

    // At 25s (10s after speech), send continuous silence every 5s up to 45s -> must still expire at 45s!
    for (let i = 0; i < 3; i++) {
      await vi.advanceTimersByTimeAsync(5000);
      client.emit('message', { data: JSON.stringify({ type: 'audio', data: silentB64 }) });
    }
    expect(getActiveVoiceSessionCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(15500);
    expect(client.sent.some((s) => JSON.parse(s).type === 'session_ended' && JSON.parse(s).reason === 'idle_timeout')).toBe(true);
    expect(getActiveVoiceSessionCount()).toBe(0);
    vi.useRealTimers();
  });

  it('tracks cumulative usageMetadata without double counting and cleans up on upstream failure', async () => {
    vi.useFakeTimers();
    const db = createStatefulCounterDb();
    const client = new MockWebSocket();
    const upstream = new MockWebSocket();

    const cfg = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
    });

    const quota = await reserveProviderQuota(db, {
      providerId: 'gemini_live',
      modelId: cfg.model,
      estimatedInputTokens: 1500,
      estimatedOutputTokens: 500,
      limits: cfg.limits,
    });
    await acquireSharedVoiceLease(db, { visitorKey: 'ip:v3', sessionId: 's-usage' });

    startGeminiLiveRelay({
      sessionId: 's-usage',
      visitorKey: 'ip:v3',
      clientSocket: client,
      config: cfg,
      db,
      quotaWindow: { minuteKey: quota.minuteKey, dayKey: quota.dayKey },
      createUpstreamSocket: () => upstream,
    });

    upstream.emit('open', {});
    upstream.emit('message', { data: JSON.stringify({ setupComplete: {} }) });
    await vi.advanceTimersByTimeAsync(10);

    // Cumulative usageMetadata updates
    upstream.emit('message', {
      data: JSON.stringify({ usageMetadata: { promptTokenCount: 600, responseTokenCount: 100, totalTokenCount: 700 } }),
    });
    upstream.emit('message', {
      data: JSON.stringify({ usageMetadata: { promptTokenCount: 1100, responseTokenCount: 250, totalTokenCount: 1350 } }),
    });
    await vi.advanceTimersByTimeAsync(10);

    // Upstream fails -> cleans up and reconciles exact 1,350 tokens (not 700 + 1350!)
    upstream.emit('error', {});
    await vi.advanceTimersByTimeAsync(20);

    const dayRow = db.rows.get(`gemini_live:all:day:${quota.dayKey}`);
    expect(dayRow?.total_tokens).toBe(1350);
    expect(await getSharedActiveVoiceSessionCount(db)).toBe(0);
    vi.useRealTimers();
  });

  it('terminates active session when independent lease renewal fails and blocks expired lease reclaim', async () => {
    vi.useFakeTimers();
    const db = createStatefulCounterDb();
    const client = new MockWebSocket();
    const upstream = new MockWebSocket();

    const cfg = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
    });

    await acquireSharedVoiceLease(db, { visitorKey: 'ip:v4', sessionId: 's-renew', leaseDurationMs: 20000 });
    startGeminiLiveRelay({
      sessionId: 's-renew',
      visitorKey: 'ip:v4',
      clientSocket: client,
      config: cfg,
      db,
      createUpstreamSocket: () => upstream,
    });

    upstream.emit('open', {});
    upstream.emit('message', { data: JSON.stringify({ setupComplete: {} }) });
    await vi.advanceTimersByTimeAsync(10);

    // Simulate lease expiry before 25s renewal interval fires
    await vi.advanceTimersByTimeAsync(25500);
    expect(client.sent.some((s) => JSON.parse(s).code === 'session_lease_lost')).toBe(true);
    expect(getActiveVoiceSessionCount()).toBe(0);
    vi.useRealTimers();
  });

  it('reconciles per-window reservations across minute boundaries without subtracting unrelated session tokens', async () => {
    const db = createStatefulCounterDb();
    // Unrelated session already accounted 5,000 tokens in min1
    db.rows.set('gemini_live:all:minute:2026-11-30T10:00', {
      id: 'gemini_live:all:minute:2026-11-30T10:00',
      provider_id: 'gemini_live',
      model_id: 'all',
      window_type: 'minute',
      window_key: '2026-11-30T10:00',
      request_count: 2,
      input_tokens: 4000,
      output_tokens: 1000,
      total_tokens: 7000, // 5,000 unrelated + 2,000 this session reserved
      rate_limit_hits: 0,
      fallback_count: 0,
      error_count: 0,
    });
    db.rows.set('gemini_live:all:day:2026-11-30', {
      id: 'gemini_live:all:day:2026-11-30',
      provider_id: 'gemini_live',
      model_id: 'all',
      window_type: 'day',
      window_key: '2026-11-30',
      request_count: 2,
      input_tokens: 4000,
      output_tokens: 1000,
      total_tokens: 7000,
      rate_limit_hits: 0,
      fallback_count: 0,
      error_count: 0,
    });
    db.rows.set('gemini_live:all:minute:2026-11-30T10:01', {
      id: 'gemini_live:all:minute:2026-11-30T10:01',
      provider_id: 'gemini_live',
      model_id: 'all',
      window_type: 'minute',
      window_key: '2026-11-30T10:01',
      request_count: 0,
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 1000, // 1,000 additional reserved in min2
      rate_limit_hits: 0,
      fallback_count: 0,
      error_count: 0,
    });

    await reconcileVoiceWindowReservations(db, {
      modelId: 'gemini-3.8-live',
      reservations: [
        { minuteKey: '2026-11-30T10:00', dayKey: '2026-11-30', reservedTokens: 2000 },
        { minuteKey: '2026-11-30T10:01', dayKey: '2026-11-30', reservedTokens: 1000 },
      ],
      actualInputTokens: 1800,
      actualOutputTokens: 400,
      usageKnown: true,
    });

    // min1 keeps 5,000 unrelated + 2,000 = 7,000; min2 adjusts 1,000 -> 200 (total 2,200 actual)
    expect(db.rows.get('gemini_live:all:minute:2026-11-30T10:00')?.total_tokens).toBe(7000);
    expect(db.rows.get('gemini_live:all:minute:2026-11-30T10:01')?.total_tokens).toBe(200);
    expect(db.rows.get('gemini_live:all:day:2026-11-30')?.total_tokens).toBe(6200);
  });

  it('serializes concurrent budget checks and blocks unchecked audio forwarding during pending reservation', async () => {
    vi.useFakeTimers();
    const baseDb = createStatefulCounterDb();
    let releaseFirstReserve!: () => void;
    const gate = new Promise<void>((r) => {
      releaseFirstReserve = r;
    });

    const slowDb = {
      ...baseDb,
      async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
        if (sql.includes('SET total_tokens = total_tokens + ?')) {
          await gate;
          return [] as T[]; // Simulate quota exhaustion
        }
        return baseDb.query<T>(sql, params);
      },
    };

    const client = new MockWebSocket();
    const upstream = new MockWebSocket();
    const cfg = resolveVoiceConfig({
      VOICE_ENABLED: 'true',
      GEMINI_LIVE_FREE_TIER_VERIFIED: 'true',
      VOICE_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      GEMINI_API_KEY: 'AIzaTestKey1234567890',
    });

    await acquireSharedVoiceLease(baseDb, { visitorKey: 'ip:v5', sessionId: 's-conc' });
    startGeminiLiveRelay({
      sessionId: 's-conc',
      visitorKey: 'ip:v5',
      clientSocket: client,
      config: cfg,
      db: slowDb,
      quotaWindow: { minuteKey: '2026-11-30T10:00', dayKey: '2026-11-30' },
      createUpstreamSocket: () => upstream,
    });

    upstream.emit('open', {});
    upstream.emit('message', { data: JSON.stringify({ setupComplete: {} }) });
    await vi.advanceTimersByTimeAsync(10);

    // Send 21 x 16,000-byte chunks spaced 1s apart -> crosses 320KB step, triggers pending reservation
    const chunk = makePcm16Base64(0.1, 8000);
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      client.emit('message', { data: JSON.stringify({ type: 'audio', data: chunk }) });
    }
    const sentBeforeGate = upstream.sent.length;
    // Chunk 21 arrives while reservation is pending
    client.emit('message', { data: JSON.stringify({ type: 'audio', data: chunk }) });
    await vi.advanceTimersByTimeAsync(10);
    // Must NOT forward chunk 21 while reservation is pending!
    expect(upstream.sent.length).toBe(sentBeforeGate);

    releaseFirstReserve();
    await vi.advanceTimersByTimeAsync(20);
    expect(client.sent.some((s) => JSON.parse(s).code === 'voice_quota_exhausted')).toBe(true);
    expect(upstream.sent.length).toBe(sentBeforeGate);
    vi.useRealTimers();
  });
});
