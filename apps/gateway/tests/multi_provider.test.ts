import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import { authMiddleware } from '../src/middleware/auth.js';
import { adminInferenceRouter } from '../src/routes/adminInference.js';
import { chatRouter } from '../src/routes/chat.js';
import { resolveInferenceConfig } from '../src/config/inferenceConfig.js';
import { ProviderRegistry } from '../src/inference/registry.js';
import {
  GroqInferenceProvider,
  buildGroqRequestPayload,
  extractGroqRateLimitHeaders,
} from '../src/inference/groq.js';
import {
  ProviderError,
  type ChatMessage,
  type InferenceOptions,
  type InferenceProvider,
  type InferenceResponse,
  type StreamChunk,
} from '../src/inference/provider.js';
import { executeWithFallback, streamWithFallback } from '../src/inference/fallback.js';
import { reserveProviderQuota } from '../src/inference/usage.js';
import {
  evaluateProviderPrivacyPolicy,
  sanitizeMessagesForExternalProvider,
} from '../src/intelligence/privacyPolicy.js';
import { classifyIntent } from '../src/intelligence/intent.js';
import { planHybridResponse } from '../src/intelligence/router.js';
import type { KnowledgeRecord } from '../src/types/knowledge.js';

function createStatefulMockD1(records: KnowledgeRecord[] = []) {
  const settings: Record<string, any> = {
    id: 'default',
    routing_mode: 'auto',
    fallback_enabled: 1,
    allow_public_knowledge_external: 0,
    allow_private_external: 0,
    groq_enabled: 1,
    groq_model: 'openai/gpt-oss-20b',
    groq_advanced_model: 'openai/gpt-oss-120b',
    groq_rpm_limit: 30,
    groq_rpd_limit: 1000,
    groq_tpm_limit: 8000,
    groq_tpd_limit: 200000,
  };
  const counters = new Map<string, any>();
  const telemetry: any[] = [];

  const db = {
    counters,
    telemetry,
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      if (sql.includes('FROM inference_settings')) {
        return [{ ...settings }] as any;
      }
      if (sql.includes('UPDATE inference_settings SET')) {
        settings.routing_mode = params[0];
        settings.fallback_enabled = params[1];
        settings.allow_public_knowledge_external = params[2];
        settings.allow_private_external = 0;
        settings.groq_enabled = params[3];
        settings.groq_model = params[4];
        settings.groq_advanced_model = params[5];
        settings.groq_rpm_limit = params[6];
        settings.groq_rpd_limit = params[7];
        settings.groq_tpm_limit = params[8];
        settings.groq_tpd_limit = params[9];
        return [] as any;
      }
      if (sql.includes('INSERT OR IGNORE INTO provider_usage_counters')) {
        const [id, provider_id, window_key] = params;
        const window_type = sql.includes("'minute'") ? 'minute' : 'day';
        if (!counters.has(id)) {
          counters.set(id, {
            id,
            provider_id,
            model_id: 'all',
            window_type,
            window_key,
            request_count: 0,
            input_tokens: 0,
            output_tokens: 0,
            total_tokens: 0,
            rate_limit_hits: 0,
          });
        }
        return [] as any;
      }
      if (sql.includes('SELECT id, window_type, request_count, total_tokens FROM provider_usage_counters')) {
        return params.map((id) => counters.get(id)).filter(Boolean) as any;
      }
      if (sql.includes('SET request_count = request_count + 1')) {
        const [estTok, id, maxReq, estTok2, maxTok] = params;
        const row = counters.get(id);
        if (!row) return [] as any;
        if (row.request_count < maxReq && row.total_tokens + estTok2 <= maxTok) {
          row.request_count += 1;
          row.total_tokens += estTok;
          return [{ id }] as any;
        }
        return [] as any;
      }
      if (sql.includes('SET request_count = MAX(0, request_count - 1)')) {
        const [estTok, id] = params;
        const row = counters.get(id);
        if (row) {
          row.request_count = Math.max(0, row.request_count - 1);
          row.total_tokens = Math.max(0, row.total_tokens - estTok);
        }
        return [] as any;
      }
      if (sql.includes('INSERT INTO inference_telemetry_events')) {
        telemetry.push({ id: params[0], provider_id: params[1], model: params[2], route: params[3], policyRoute: params[4] });
        return [] as any;
      }
      if (sql.includes('SELECT provider_id, model_id, request_count')) {
        return Array.from(counters.values()).filter((c) => c.window_type === 'day' && c.window_key === params[0]) as any;
      }
      if (sql.includes('FROM inference_telemetry_events')) {
        return [{ total: telemetry.length, fallbacks: 0, bypasses: 0, avg_latency: 10 }] as any;
      }
      if (sql.includes('knowledge_tags')) {
        return records.flatMap((r) => r.tags.map((t) => ({ record_id: r.id, tag: t }))) as any;
      }
      if (sql.includes('knowledge_aliases')) {
        return records.flatMap((r) => r.aliases.map((a) => ({ record_id: r.id, alias: a.alias, language: a.language }))) as any;
      }
      const visSet = new Set(params.filter((p) => p === 'public' || p === 'private'));
      return records.filter((r) => visSet.size === 0 || visSet.has(r.visibility)) as any;
    },
    prepare(sql: string) {
      let args: any[] = [];
      return {
        bind(...b: any[]) {
          args = b;
          return this;
        },
        async all<T = any>() {
          const results = await db.query<T>(sql, args);
          return { results };
        },
        async first<T = any>() {
          const results = await db.query<T>(sql, args);
          return results[0] || null;
        },
        async run() {
          await db.query(sql, args);
          return { success: true };
        },
      };
    },
  };
  return db;
}

const sampleCatalogRecords: KnowledgeRecord[] = [
  {
    id: 'technical-commoditychain',
    source_id: 'tech',
    heading_path: 'Technical and Professional Profile > Projects > CommodityChain',
    title: 'CommodityChain',
    content: 'Real-time commodity market intelligence using Next.js, FastAPI, and TypeScript.',
    category: 'technical',
    visibility: 'public',
    language: 'en',
    content_hash: 'p1',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['projects', 'commoditychain'],
    aliases: [],
  },
  {
    id: 'technical-cargovision-ai',
    source_id: 'tech',
    heading_path: 'Technical and Professional Profile > Projects > CargoVision AI',
    title: 'CargoVision AI',
    content: 'Local-first railway wagon inspection with computer vision using PyTorch and YOLOv8.',
    category: 'technical',
    visibility: 'public',
    language: 'en',
    content_hash: 'p2',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['projects', 'cargovision'],
    aliases: [],
  },
  {
    id: 'technical-open-workers',
    source_id: 'tech',
    heading_path: 'Technical and Professional Profile > Projects > Open Workers',
    title: 'Open Workers',
    content: 'Edge serverless compute platform built with Cloudflare Workers and TypeScript.',
    category: 'technical',
    visibility: 'public',
    language: 'en',
    content_hash: 'p3',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['projects', 'open-workers'],
    aliases: [],
  },
  {
    id: 'technical-cloud-monitor',
    source_id: 'tech',
    heading_path: 'Technical and Professional Profile > Projects > Cloud Monitor',
    title: 'Cloud Monitor',
    content: 'Cloud infrastructure uptime and SLA tracking platform built with Node.js.',
    category: 'technical',
    visibility: 'public',
    language: 'en',
    content_hash: 'p4',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['projects', 'cloud-monitor'],
    aliases: [],
  },
  {
    id: 'technical-pdfkholo',
    source_id: 'tech',
    heading_path: 'Technical and Professional Profile > Projects > PDFKholo',
    title: 'PDFKholo',
    content: 'Privacy-first browser PDF processing toolkit built with React and WebAssembly.',
    category: 'technical',
    visibility: 'public',
    language: 'en',
    content_hash: 'p5',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['projects', 'pdfkholo'],
    aliases: [],
  },
  {
    id: 'technical-quantum-dynamic-sync',
    source_id: 'tech',
    heading_path: 'Technical and Professional Profile > Additional projects and documentation repositories > QuantumDynamicSync',
    title: 'QuantumDynamicSync',
    content: 'Additional experimental sync CLI built in Go for multi-node state.',
    category: 'technical',
    visibility: 'public',
    language: 'en',
    content_hash: 'p6',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['projects', 'quantum'],
    aliases: [],
  },
  {
    id: 'education-school-education',
    source_id: 'edu',
    heading_path: 'Education > School Education',
    title: 'School Education',
    content: '| Level | Board | Marks |\n|---|---|---|\n| Class 10 | CBSE | 72% |\n| Class 12 | CBSE | 75% |',
    category: 'education',
    visibility: 'private',
    language: 'en',
    content_hash: 's1',
    version: 1,
    status: 'active',
    metadata: {},
    tags: ['school', 'marks', 'cbse'],
    aliases: [],
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phase 5B Multi-Provider Inference, Groq Adapter & Registry', () => {
  it('constructs valid GPT-OSS Groq payloads without conflicting reasoning flags and parses rate headers', () => {
    const payload = buildGroqRequestPayload(
      [{ role: 'user', content: 'Explain attention' }],
      'openai/gpt-oss-20b',
      true,
      { temperature: 0.4, maxTokens: 512, reasoningEffort: 'low' }
    );
    expect(payload.model).toBe('openai/gpt-oss-20b');
    expect(payload.stream).toBe(true);
    expect(payload.reasoning_effort).toBe('low');
    expect(payload.reasoning_format).toBe('hidden');
    expect(payload.include_reasoning).toBeUndefined();

    const payloadAlt = buildGroqRequestPayload(
      [{ role: 'user', content: 'Explain attention' }],
      'openai/gpt-oss-20b',
      false,
      { includeReasoning: false }
    );
    expect(payloadAlt.include_reasoning).toBe(false);
    expect(payloadAlt.reasoning_format).toBeUndefined();

    const headers = new Headers({
      'x-ratelimit-limit-requests': '30',
      'x-ratelimit-remaining-requests': '28',
      'x-ratelimit-limit-tokens': '8000',
      'x-ratelimit-remaining-tokens': '7500',
      'retry-after': '12',
    });
    const parsed = extractGroqRateLimitHeaders(headers);
    expect(parsed?.remainingRequests).toBe(28);
    expect(parsed?.retryAfterSeconds).toBe(12);
  });

  it('normalizes Groq 401 and 429 HTTP failures without leaking API keys', async () => {
    const secret = 'gsk_super_secret_test_value_1234567890';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), { status: 401 })
    );

    const groq = new GroqInferenceProvider({ apiKey: secret, enabled: true });
    let capturedErr: any;
    try {
      await groq.chat([{ role: 'user', content: 'hi' }]);
    } catch (e) {
      capturedErr = e;
    }
    expect(capturedErr).toBeInstanceOf(ProviderError);
    expect(capturedErr.category).toBe('auth_error');
    expect(JSON.stringify(capturedErr)).not.toContain(secret);
    expect(capturedErr.message).not.toContain(secret);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Rate limit exceeded' } }), {
        status: 429,
        headers: { 'retry-after': '9' },
      })
    );
    try {
      await groq.chat([{ role: 'user', content: 'hi' }]);
    } catch (e: any) {
      expect(e.category).toBe('rate_limit');
      expect(e.retryAfterSeconds).toBe(9);
    }
  });

  it('opens circuit breaker cleanly on auth errors and transient streaks', () => {
    const reg = new ProviderRegistry();
    reg.register(new GroqInferenceProvider({ apiKey: 'gsk_dummy_1234567890123', enabled: true }));
    expect(reg.isProviderEligible('groq', 'text_generation')).toBe(true);

    reg.markFailure('groq', 'auth_error', 'Unauthorized', undefined, 1000);
    expect(reg.isCircuitOpen('groq', 2000)).toBe(true);
    expect(reg.isProviderEligible('groq', 'text_generation', 2000)).toBe(false);

    reg.markSuccess('groq');
    expect(reg.isCircuitOpen('groq', 2000)).toBe(false);
  });
});

describe('Phase 5B Privacy Boundary, Atomic Quota & Bounded Fallback', () => {
  it('strictly blocks private records, owner personal history, and unapproved public knowledge from Groq and scrubs tokens', () => {
    const defaultCfg = resolveInferenceConfig({ GROQ_API_KEY: 'gsk_valid_key_1234567890123' }, null);
    expect(defaultCfg.allowPrivateDataExternal).toBe(false);
    expect(defaultCfg.allowPublicKnowledgeExternal).toBe(false);

    // Private knowledge is always forbidden on Groq
    expect(
      evaluateProviderPrivacyPolicy(
        'groq',
        {
          containsPrivateKnowledge: true,
          containsApprovedPublicKnowledge: false,
          isOwnerConversation: true,
          hasPrivateOrPersonalHistory: true,
          isGeneralConversation: false,
        },
        defaultCfg
      ).allowed
    ).toBe(false);

    // Public knowledge is blocked unless explicit owner opt-in is enabled
    expect(
      evaluateProviderPrivacyPolicy(
        'groq',
        {
          containsPrivateKnowledge: false,
          containsApprovedPublicKnowledge: true,
          isOwnerConversation: false,
          hasPrivateOrPersonalHistory: true,
          isGeneralConversation: false,
        },
        defaultCfg
      ).allowed
    ).toBe(false);

    const optInCfg = resolveInferenceConfig(
      { GROQ_API_KEY: 'gsk_valid_key_1234567890123' },
      { allow_public_knowledge_external: 1 }
    );
    expect(
      evaluateProviderPrivacyPolicy(
        'groq',
        {
          containsPrivateKnowledge: false,
          containsApprovedPublicKnowledge: true,
          isOwnerConversation: false,
          hasPrivateOrPersonalHistory: false,
          isGeneralConversation: false,
        },
        optInCfg
      ).allowed
    ).toBe(true);

    const scrubbed = sanitizeMessagesForExternalProvider(
      [
        { role: 'system', content: 'helpful' },
        { role: 'user', content: 'Here is aylm_live_abc123456 and Bearer secret_tok_987654321' },
      ],
      {
        containsPrivateKnowledge: false,
        containsApprovedPublicKnowledge: false,
        isOwnerConversation: false,
        hasPrivateOrPersonalHistory: false,
        isGeneralConversation: true,
      },
      defaultCfg
    );
    expect(scrubbed[1].content).not.toContain('aylm_live_abc123456');
    expect(scrubbed[1].content).toContain('[REDACTED_CREDENTIAL]');
  });

  it('enforces atomic free-tier D1 quota ceilings under concurrent requests', async () => {
    const db = createStatefulMockD1();
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        reserveProviderQuota(db, {
          providerId: 'groq',
          modelId: 'openai/gpt-oss-20b',
          estimatedInputTokens: 50,
          estimatedOutputTokens: 100,
          limits: { rpm: 5, rpd: 100, tpm: 10000, tpd: 100000 }, // 90% of 5 = 4 RPM ceiling
        })
      )
    );
    const allowedCount = results.filter((r) => r.allowed).length;
    const blockedCount = results.filter((r) => !r.allowed && r.outcome === 'local_budget_exhausted').length;
    expect(allowedCount).toBe(4);
    expect(blockedCount).toBe(8);
  });

  it('falls back single-hop before first visible token and aborts cleanly without splicing after first token', async () => {
    const db = createStatefulMockD1();
    const cfg = resolveInferenceConfig({ GROQ_API_KEY: 'gsk_valid_key_1234567890123' }, null);

    const failingGroq: InferenceProvider = {
      name: 'groq',
      async isAvailable() { return true; },
      async chat(): Promise<InferenceResponse> {
        throw new ProviderError({ providerId: 'groq', category: 'rate_limit', message: '429 limit', retryAfterSeconds: 5, retryable: true });
      },
      async *chatStream(): AsyncIterable<StreamChunk> {
        throw new ProviderError({ providerId: 'groq', category: 'rate_limit', message: '429 limit', retryable: true });
      },
    };
    const healthyOllama: InferenceProvider = {
      name: 'ollama',
      async isAvailable() { return true; },
      async chat(): Promise<InferenceResponse> {
        return { role: 'assistant', content: 'Fallback response from local Qwen3.', modelId: 'ayushlm-v1', finishReason: 'stop' };
      },
      async *chatStream(): AsyncIterable<StreamChunk> {
        yield { content: 'Fallback ', done: false, modelId: 'ayushlm-v1' };
        yield { content: 'from Ollama.', done: true, finishReason: 'stop', modelId: 'ayushlm-v1' };
      },
    };

    const reg = new ProviderRegistry().register(failingGroq).register(healthyOllama);
    const execRes = await executeWithFallback({
      registry: reg,
      db,
      config: cfg,
      primary: { providerId: 'groq', modelId: 'openai/gpt-oss-20b', options: {}, routingReason: 'test' },
      fallback: { providerId: 'ollama', modelId: 'ayushlm-v1', options: {}, routingReason: 'backup' },
      messages: [{ role: 'user', content: 'Explain black holes' }],
      privacyContext: {
        containsPrivateKnowledge: false,
        containsApprovedPublicKnowledge: false,
        isOwnerConversation: false,
        hasPrivateOrPersonalHistory: false,
        isGeneralConversation: true,
      },
      route: 'ROUTE_F_GENERAL_LLM',
      policyRoute: 'ROUTE_F_GENERAL_CONVERSATION',
    });

    expect(execRes.usedProviderId).toBe('ollama');
    expect(execRes.fallbackOccurred).toBe(true);
    expect(execRes.response.content).toContain('local Qwen3');

    // Now test midstream interruption invariant after first token emitted
    const midFailOllama: InferenceProvider = {
      name: 'ollama',
      async isAvailable() { return true; },
      async chat(): Promise<InferenceResponse> { return { role: 'assistant', content: 'ok', modelId: 'ayushlm-v1', finishReason: 'stop' }; },
      async *chatStream(): AsyncIterable<StreamChunk> {
        yield { content: 'Partial first token ', done: false };
        throw new ProviderError({ providerId: 'ollama', category: 'network_error', message: 'Socket dropped', retryable: true });
      },
    };
    const reg2 = new ProviderRegistry().register(midFailOllama).register({
      ...healthyOllama,
      name: 'groq',
    });

    const events: string[] = [];
    let gotInterrupted = false;
    for await (const ev of streamWithFallback({
      registry: reg2,
      db,
      config: cfg,
      primary: { providerId: 'ollama', modelId: 'ayushlm-v1', options: {}, routingReason: 'local' },
      fallback: { providerId: 'groq', modelId: 'openai/gpt-oss-20b', options: {}, routingReason: 'backup' },
      messages: [{ role: 'user', content: 'Tell a story' }],
      privacyContext: {
        containsPrivateKnowledge: false,
        containsApprovedPublicKnowledge: false,
        isOwnerConversation: false,
        hasPrivateOrPersonalHistory: false,
        isGeneralConversation: true,
      },
      route: 'ROUTE_F_GENERAL_LLM',
      policyRoute: 'ROUTE_F_GENERAL_CONVERSATION',
    })) {
      if (ev.type === 'token' && ev.token) events.push(ev.token);
      if (ev.type === 'interrupted') gotInterrupted = true;
    }

    expect(events.join('')).toBe('Partial first token ');
    expect(gotInterrupted).toBe(true);
  });
});

describe('Phase 5B Regression Fixes for Failures A, B, C & Dynamic Catalog', () => {
  it('fixes Failure A ("I want in points of his projects detailed summary") & Failure B ("what about other projects")', async () => {
    const db = createStatefulMockD1(sampleCatalogRecords);

    // Failure A: must NOT be misclassified as followup_summarize and must NOT cap at 4!
    const clsA = classifyIntent('I want in points of his projects detailed summary');
    expect(clsA.intent).toBe('personal_projects');
    expect(clsA.detailPreference).toBe('detailed');

    const planA = await planHybridResponse({
      messages: [{ role: 'user', content: 'I want in points of his projects detailed summary' }],
      allowedVisibility: ['public'],
      db,
    });
    expect(planA.route).toBe('ROUTE_B_DIRECT_FACT');
    expect(planA.deterministicText).toContain('CommodityChain');
    expect(planA.deterministicText).toContain('PDFKholo'); // 5th flagship project previously clipped at 4!
    expect(planA.deterministicText).toContain('additional documented repositories'); // cues remaining without duplicating details!

    // Failure B: follow-up "what about other projects" omits "Ayush" and must exclude already shown flagship projects!
    const planB = await planHybridResponse({
      messages: [
        { role: 'user', content: 'I want in points of his projects detailed summary' },
        { role: 'assistant', content: planA.deterministicText! },
        { role: 'user', content: 'what about other projects' },
      ],
      allowedVisibility: ['public'],
      db,
    });
    expect(planB.route).toBe('ROUTE_B_DIRECT_FACT');
    expect(planB.deterministicText).toContain('QuantumDynamicSync');
    expect(planB.deterministicText).not.toContain('**CommodityChain:**');
    expect(planB.deterministicText).not.toContain('Apache Kafka');

    // Follow-up #2 after everything exhausted -> honest boundary, zero hallucination!
    const planExhausted = await planHybridResponse({
      messages: [
        { role: 'user', content: 'I want in points of his projects detailed summary' },
        { role: 'assistant', content: planA.deterministicText! },
        { role: 'user', content: 'what about other projects' },
        { role: 'assistant', content: planB.deterministicText! },
        { role: 'user', content: 'any other projects left?' },
      ],
      allowedVisibility: ['public'],
      db,
    });
    expect(planExhausted.route).toBe('ROUTE_B_DIRECT_FACT');
    expect(planExhausted.deterministicText).toContain('already covered all');

    // Dynamically detects unseen D1 project title even without hardcoding it in intent.ts
    const dynamicPlan = await planHybridResponse({
      messages: [{ role: 'user', content: 'Tell me about QuantumDynamicSync' }],
      allowedVisibility: ['public'],
      db,
    });
    expect(dynamicPlan.planMeta.intent).toBe('personal_projects');
  });

  it('fixes Failure C: routes casual chat, humor, creative hypotheticals & "you" general queries naturally', async () => {
    const db = createStatefulMockD1(sampleCatalogRecords);
    const cfg = resolveInferenceConfig({ GROQ_API_KEY: 'gsk_valid_key_1234567890123' }, null);

    for (const q of [
      'Hey bro, how are you?',
      'Roast Ayush as a developer',
      'Imagine Ayush builds a billion-dollar startup.',
      'Do you know how black holes form? Explain simply.',
    ]) {
      const plan = await planHybridResponse({
        messages: [{ role: 'user', content: q }],
        allowedVisibility: ['public'],
        db,
        config: cfg,
      });
      expect(plan.route).toBe('ROUTE_F_GENERAL_LLM');
      expect(plan.policyRoute).toBe('ROUTE_F_GENERAL_CONVERSATION');
      expect(plan.abstained).toBe(false);
      expect(plan.primaryTarget?.providerId).toBe('groq');
      expect(plan.fallbackTarget?.providerId).toBe('ollama');
    }

    // Unknown personal fact emits friendly Helpful Uncertainty while keeping backward-compatible abstained flag
    const unk = await planHybridResponse({
      messages: [{ role: 'user', content: "What is Ayush Raj's blood group?" }],
      allowedVisibility: ['public'],
      db,
      config: cfg,
    });
    expect(unk.route).toBe('ROUTE_D_ABSTENTION');
    expect(unk.policyRoute).toBe('ROUTE_E_HELPFUL_UNCERTAINTY');
    expect(unk.abstained).toBe(true);
    expect(unk.deterministicText).not.toBe('I do not have that information about Ayush Raj yet.');
  });
});

describe('Phase 5B Admin Inference Control Security & Authorization', () => {
  it('enforces Owner-only access, never exposes GROQ_API_KEY, and locks allow_private_external', async () => {
    const db = createStatefulMockD1(sampleCatalogRecords);
    const app = new Hono<{ Bindings: any }>();
    app.use('*', authMiddleware as any);
    app.route('/v1/admin/inference', adminInferenceRouter);

    const secretKey = 'gsk_live_never_expose_in_http_12345678';
    const env = {
      DB: db,
      ENVIRONMENT: 'development',
      GROQ_API_KEY: secretKey,
      OWNER_PASSWORD_HASH: undefined,
    };

    // Public unauthenticated caller -> blocked 401
    const unauth = await app.request('/v1/admin/inference', { method: 'GET' }, env);
    expect(unauth.status).toBe(401);

    // Owner bearer / dev session check using mock owner session row? Let's test direct owner middleware via authContext
    const ownerApp = new Hono<{ Bindings: any }>();
    ownerApp.use('*', async (c, next) => {
      c.set('authContext', { type: 'owner', scopes: ['public:read', 'private:read', 'admin:write'], callerName: 'owner' } as any);
      await next();
    });
    ownerApp.route('/v1/admin/inference', adminInferenceRouter);

    const ownerGet = await ownerApp.request('/v1/admin/inference', { method: 'GET' }, env);
    expect(ownerGet.status).toBe(200);
    const rawBody = await ownerGet.text();
    expect(rawBody).not.toContain(secretKey);
    const parsed = JSON.parse(rawBody);
    expect(parsed.settings.groq_configured).toBe(true);
    expect(parsed.settings.allow_private_data_external).toBe(false);

    // Attempting to open allow_private_external via HTTP API -> 403 Forbidden!
    const forbiddenPut = await ownerApp.request(
      '/v1/admin/inference/settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allow_private_external: true }),
      },
      env
    );
    expect(forbiddenPut.status).toBe(403);

    // Valid owner update of routing_mode & allow_public_knowledge_external succeeds
    const validPut = await ownerApp.request(
      '/v1/admin/inference/settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routing_mode: 'prefer_groq', allow_public_knowledge_external: true }),
      },
      env
    );
    expect(validPut.status).toBe(200);
    const putData: any = await validPut.json();
    expect(putData.settings.routing_mode).toBe('prefer_groq');
    expect(putData.settings.allow_public_knowledge_external).toBe(true);
  });
});
