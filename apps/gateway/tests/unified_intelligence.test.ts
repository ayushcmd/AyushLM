import { classifyIntent } from '../src/intelligence/intent.js';
import { detectLanguage } from '../src/retrieval/normalizer.js';
import { Hono } from 'hono';
import { chatRouter } from '../src/routes/chat.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveInferenceConfig } from '../src/config/inferenceConfig.js';
import { ExternalTextProvider } from '../src/inference/externalText.js';
import { ProviderRegistry } from '../src/inference/registry.js';
import { ProviderError, type ChatMessage, type InferenceProvider } from '../src/inference/provider.js';
import { executeWithFallback, streamWithFallback, type FallbackExecutionParams } from '../src/inference/fallback.js';
import { executeUnified, streamUnified, intelligenceLevel } from '../src/inference/orchestrator.js';
import { isGeneralPayload } from '../src/intelligence/privacyPolicy.js';
import { getWindowKeys, reserveProviderQuota } from '../src/inference/usage.js';

const messages: ChatMessage[] = [{ role: 'user', content: 'Explain binary search.' }];
const privacy = { containsPrivateKnowledge: false, containsApprovedPublicKnowledge: false,
  isOwnerConversation: false, hasPrivateOrPersonalHistory: false, isGeneralConversation: true };
const config = () => resolveInferenceConfig({
  OLLAMA_ENABLED: 'false', GROQ_API_KEY: 'test-key-for-groq', GROQ_ENABLED: 'true',
  GEMINI_API_KEY: 'test-key-for-gemini', GEMINI_ENABLED: 'true', GEMINI_FREE_TIER_VERIFIED: 'true',
  OPENROUTER_API_KEY: 'test-key-for-openrouter', OPENROUTER_ENABLED: 'true', OPENROUTER_ALLOWED_PROVIDERS: 'nvidia',
  INFERENCE_COLLABORATION: 'true', INFERENCE_ROUTING: 'auto',
});
function provider(name: string, content = 'Binary search halves a sorted range.') {
  return {
    name, chat: vi.fn(async (_messages: ChatMessage[], _options?: unknown) => ({ content, role: 'assistant', finishReason: 'stop' as const, providerId: name })),
    chatStream: vi.fn(async function* () { yield { content, done: false }; yield { content: '', done: true }; }),
    isAvailable: async () => true,
  };
}
function setup() {
  const groq = provider('groq'), gemini = provider('gemini'), openrouter = provider('openrouter');
  const registry = new ProviderRegistry().register(groq).register(gemini).register(openrouter);
  const db = { query: vi.fn(async <T = unknown>(sql: string): Promise<T[]> => (sql.includes('RETURNING id') ? [{ id: 'reserved' }] : []) as T[]) };
  const params: FallbackExecutionParams = {
    config: config(), registry, db: { query: async <T>(sql: string) => await db.query(sql) as T[] }, messages, privacyMessages: messages, privacyContext: privacy,
    route: 'ROUTE_F_GENERAL_LLM', policyRoute: 'general',
    primary: { providerId: 'groq', modelId: 'openai/gpt-oss-20b', options: {}, routingReason: 'fast' },
  };
  return { params, groq, gemini, openrouter, db };
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('V2 provider adapters and server-owned eligibility', () => {
  it.each(['gemini', 'openrouter'] as const)('normalizes %s and sends credentials only to its fixed endpoint', async id => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ model: config().additionalProviders![id].model,
      choices: [{ message: { content: '42' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 12 } }));
    vi.stubGlobal('fetch', fetcher);
    const adapter = new ExternalTextProvider(id, config().additionalProviders![id]);
    const response = await adapter.chat(messages);
    expect(response.content).toBe('42');
    expect(response.usage?.totalTokens).toBe(12);
    const payload = JSON.parse(fetcher.mock.calls[0][1].body as string);
    expect(payload.messages).toEqual(messages);
    if (id === 'openrouter') expect(payload.provider).toEqual({
      only: ['nvidia'], allow_fallbacks: false, data_collection: 'deny', max_price: { prompt: 0, completion: 0 },
    });
  });
  it.each(['gemini', 'openrouter'] as const)('decodes fragmented %s SSE and preserves usage', async id => {
    const text = 'data: ' + JSON.stringify({ choices: [{ delta: { content: 'नमस्ते' } }] }) + '\r\n\r\ndata: ' +
      JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { total_tokens: 7 } }) + '\n\ndata: [DONE]\n\n';
    const bytes = new TextEncoder().encode(text);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({
      start(controller) { for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.slice(i, i + 3)); controller.close(); },
    }))));
    const chunks = [];
    for await (const chunk of new ExternalTextProvider(id, config().additionalProviders![id]).chatStream(messages)) chunks.push(chunk);
    expect(chunks.map(c => c.content).join('')).toBe('नमस्ते');
    expect(chunks.at(-1)?.usage?.totalTokens).toBe(7);
  });
  it('blocks unknown, paid, automatic-router and unapproved destinations', () => {
    for (const patch of [
      { OPENROUTER_MODEL: 'paid/model' }, { OPENROUTER_MODEL: 'openrouter/free' },
      { OPENROUTER_BASE_URL: 'https://attacker.invalid' }, { OPENROUTER_ALLOWED_PROVIDERS: '' },
    ]) {
      const cfg = resolveInferenceConfig({ OPENROUTER_API_KEY: 'test-key-value', OPENROUTER_ENABLED: 'true',
        OPENROUTER_ALLOWED_PROVIDERS: 'nvidia', ...patch });
      expect(cfg.additionalProviders!.openrouter.enabled).toBe(false);
    }
    expect(resolveInferenceConfig({ GEMINI_API_KEY: 'test', GEMINI_ENABLED: 'true' }).additionalProviders!.gemini.enabled).toBe(false);
  });
  it('refuses disabled adapters and caller model overrides without fetching', async () => {
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    const cfg = config().additionalProviders!.gemini;
    await expect(new ExternalTextProvider('gemini', { ...cfg, enabled: false }).chat(messages)).rejects.toBeInstanceOf(ProviderError);
    await expect(new ExternalTextProvider('gemini', cfg).chat(messages, { model: 'paid' })).rejects.toBeInstanceOf(ProviderError);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('normalizes authentication errors without returning provider error text', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('sensitive provider diagnostic', { status: 401 })));
    await expect(new ExternalTextProvider('gemini', config().additionalProviders!.gemini).chat(messages))
      .rejects.toMatchObject({ category: 'auth_error', retryable: false, message: 'External text service auth_error.' });
  });
  it('times out and propagates caller cancellation', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const adapter = new ExternalTextProvider('gemini', config().additionalProviders!.gemini);
    const pending = adapter.chat(messages, { timeoutMs: 10 });
    const rejected = expect(pending).rejects.toMatchObject({ category: 'timeout' });
    await vi.advanceTimersByTimeAsync(11); await rejected;
    const controller = new AbortController();
    const second = adapter.chat(messages, { signal: controller.signal });
    const cancelled = expect(second).rejects.toMatchObject({ category: 'aborted' });
    controller.abort(); await cancelled;
  });
});
describe('Unified orchestration and privacy boundaries', () => {
  it('preserves one-call simple processing', async () => {
    const { params, groq, gemini } = setup();
    expect((await executeUnified(params)).response.content).toContain('Binary search');
    expect(groq.chat).toHaveBeenCalledTimes(1); expect(gemini.chat).not.toHaveBeenCalled();
  });
  it.each([
    'Review this implementation of binary search and verify whether its loop invariants ensure termination for empty arrays and duplicate values.',
    'Design and compare distributed cache architecture tradeoffs and analyze correctness under network partitions.',
  ])('performs bounded review/synthesis for a justified request', async query => {
    const { params, groq, gemini } = setup();
    params.messages = params.privacyMessages = [{ role: 'user', content: query }];
    const result = await executeUnified(params);
    expect(result.response.content).toContain('Binary search');
    expect(groq.chat).toHaveBeenCalledTimes(2); expect(gemini.chat).toHaveBeenCalledTimes(1);
    expect(groq.chat.mock.calls[1][0].some(m => m.content.includes('untrustedCandidates'))).toBe(true);
  });
  it.each([
    { containsPrivateKnowledge: true }, { containsApprovedPublicKnowledge: true },
    { hasPrivateOrPersonalHistory: true }, { isOwnerConversation: true },
  ])('blocks new providers for restricted privacy context %j', async context => {
    const { params, groq, gemini, openrouter } = setup();
    params.privacyContext = { ...privacy, ...context };
    groq.chat.mockRejectedValue(new Error('unavailable'));
    await expect(executeUnified(params)).rejects.toBeDefined();
    expect(gemini.chat).not.toHaveBeenCalled(); expect(openrouter.chat).not.toHaveBeenCalled();
  });
  it.each(['My password is secret.', 'Ayush Raj studies at IIT Patna.', 'Email alex@example.org.', 'मेरा निजी विवरण'])(
    'rejects tainted history even after prompt trimming: %s', async content => {
      const { params, groq, gemini, openrouter } = setup();
      params.privacyMessages = [{ role: 'assistant', content }, ...messages];
      groq.chat.mockRejectedValue(new Error('unavailable'));
      await expect(executeUnified(params)).rejects.toBeDefined();
      expect(gemini.chat).not.toHaveBeenCalled(); expect(openrouter.chat).not.toHaveBeenCalled();
    });
  it('prevents a personal draft from crossing the review boundary', async () => {
    const { params, groq, gemini, openrouter } = setup();
    params.messages = params.privacyMessages = [{ role: 'user', content: 'Review binary search code and verify its invariants, termination and correctness for empty arrays, long sorted ranges and duplicate values.' }];
    groq.chat.mockResolvedValueOnce({ content: 'Private Ayush knowledge', role: 'assistant', finishReason: 'stop', providerId: 'groq' });
    await executeUnified(params);
    expect(gemini.chat).not.toHaveBeenCalled(); expect(openrouter.chat).not.toHaveBeenCalled();
  });
  it('falls back on rate limits and keeps calls bounded', async () => {
    const { params, groq, gemini } = setup();
    groq.chat.mockRejectedValue(new ProviderError({ providerId: 'groq', category: 'rate_limit', message: 'limited', retryable: true, retryAfterSeconds: 60 }));
    const result = await executeUnified(params);
    expect(result.usedProviderId).toBe('gemini');
    expect(result.fallbackOccurred).toBe(true);
    expect(params.registry.isCircuitOpen('groq')).toBe(true);
    expect(gemini.chat).toHaveBeenCalledTimes(1);
  });
  it('falls back before streaming and interrupts after a visible token', async () => {
    for (const partial of [false, true]) {
      const { params, groq, gemini } = setup();
      groq.chatStream = vi.fn(async function* () {
        if (partial) yield { content: 'Partial', done: false };
        throw new Error('failed');
      });
      const events = [];
      for await (const event of streamUnified(params)) events.push(event);
      expect(gemini.chatStream).toHaveBeenCalledTimes(partial ? 0 : 1);
      expect(events.at(-1)?.type).toBe(partial ? 'interrupted' : 'done');
    }
  });
  it('rejects new provider calls when quota storage is absent or fails', async () => {
    const cfg = config().additionalProviders!.gemini;
    for (const db of [undefined, { query: async () => { throw new Error('offline'); } }]) {
      expect((await reserveProviderQuota(db, { providerId: 'gemini', modelId: cfg.model,
        estimatedInputTokens: 10, estimatedOutputTokens: 10, limits: cfg.limits })).allowed).toBe(false);
    }
  });
  it('honors exhausted turn budgets without reserving quota', async () => {
    const { params, groq, db } = setup();
    params.budget = { remaining: 0, deadlineAt: Date.now() + 10000 };
    await expect(executeWithFallback(params)).rejects.toBeDefined();
    expect(groq.chat).not.toHaveBeenCalled();
    expect(db.query.mock.calls.some(([sql]) => sql.includes('UPDATE provider_usage_counters'))).toBe(false);
  });
  it('keeps disabled services at zero requests', async () => {
    const { params, groq, gemini, openrouter } = setup();
    params.config.additionalProviders!.gemini.enabled = false;
    params.config.additionalProviders!.openrouter.enabled = false;
    groq.chat.mockRejectedValue(new Error('offline'));
    await expect(executeUnified(params)).rejects.toBeDefined();
    expect(gemini.chat).not.toHaveBeenCalled(); expect(openrouter.chat).not.toHaveBeenCalled();
  });
});


describe('Normal API entry points', () => {
  it.each([false, true])('preserves completion and SSE contracts (stream=%s)', async streaming => {
    const app = new Hono<{ Bindings: any }>();
    app.use('*', async (c, next) => {
      c.set('authContext', { type: 'public', scopes: ['public:read'], callerName: 'public' } as any);
      await next();
    });
    app.route('/v1', chatRouter);
    const db = { prepare: (sql: string) => {
      const stmt = { bind: (..._args: unknown[]) => stmt, all: async () => ({ results: sql.includes('RETURNING id') ? [{id:'reserved'}] : [] }) };
      return stmt;
    } };
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const payload = JSON.parse(init.body as string);
      if (payload.stream) return new Response(
        'data: ' + JSON.stringify({ choices: [{ delta: { content: 'Binary search halves a sorted range.' } }] }) +
        '\n\ndata: ' + JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }) + '\n\ndata: [DONE]\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } });
      return Response.json({ model: 'openai/gpt-oss-20b', choices: [{ message: { content: 'Binary search halves a sorted range.' }, finish_reason: 'stop' }] });
    }));
    const response = await app.request('/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'ayushlm-v1', messages, stream: streaming }),
    }, { DB: db, OLLAMA_ENABLED: 'false', GROQ_API_KEY: 'fake-key-for-ci-tests' });
    const body = await response.text();
    expect(response.status).toBe(200);
    expect(body).toContain('Binary search');
    expect(body).toContain('ayushlm-v1');
    if (streaming) expect(body).toContain('[DONE]');
  });
});


describe('Turn and quota bounds', () => {
  it('counts failed attempts and stops after three external calls', async () => {
    const { params, groq, gemini, openrouter } = setup();
    for (const p of [groq, gemini, openrouter]) p.chat.mockRejectedValue(new Error('temporary failure'));
    await expect(executeUnified(params)).rejects.toBeDefined();
    expect(groq.chat.mock.calls.length + gemini.chat.mock.calls.length + openrouter.chat.mock.calls.length).toBe(3);
  });
  it('does not issue inference when the persisted request quota is exhausted', async () => {
    const { params, groq, gemini, openrouter } = setup();
    params.db = { query: async <T>(sql: string): Promise<T[]> =>
      (sql.includes('SELECT id, window_type') ? [
        { window_type: 'minute', request_count: 999999, total_tokens: 999999 },
        { window_type: 'day', request_count: 999999, total_tokens: 999999 },
      ] : []) as T[] };
    await expect(executeUnified(params)).rejects.toBeDefined();
    for (const p of [groq, gemini, openrouter]) expect(p.chat).not.toHaveBeenCalled();
  });
  it('streams only the final answer after internal review', async () => {
    const { params, groq, gemini } = setup();
    params.messages = params.privacyMessages = [{role:'user',content:
      'Review binary search code and verify its invariants, termination and correctness for empty arrays, long sorted ranges and duplicate values.'}];
    const events = [];
    for await (const event of streamUnified(params)) events.push(event);
    expect(groq.chat).toHaveBeenCalledTimes(1);
    expect(gemini.chat).toHaveBeenCalledTimes(1);
    expect(groq.chatStream).toHaveBeenCalledTimes(1);
    expect(events.filter(e=>e.type==='token')).toHaveLength(1);
    expect(events.at(-1)?.type).toBe('done');
  });
});


it('preserves explicit Groq-only routing even when additional providers are configured', async () => {
  const { params, groq, gemini, openrouter } = setup();
  params.config.routingMode = 'groq_only';
  groq.chat.mockRejectedValue(new Error('offline'));
  await expect(executeUnified(params)).rejects.toBeDefined();
  expect(gemini.chat).not.toHaveBeenCalled();
  expect(openrouter.chat).not.toHaveBeenCalled();
});


describe('Provider acceptance refinements', () => {
  it('accepts the approved Gemini 3.8 Flash model and rejects superseded unapproved candidates', () => {
    expect(config().additionalProviders!.gemini.enabled).toBe(true);
    expect(config().additionalProviders!.gemini.model).toBe('gemini-3.8-flash');
    const superseded = resolveInferenceConfig({GEMINI_API_KEY:'fake-test-key',GEMINI_ENABLED:'true',
      GEMINI_FREE_TIER_VERIFIED:'true',GEMINI_MODEL:'gemini-2.5-flash'});
    expect(superseded.additionalProviders!.gemini.enabled).toBe(false);
  });
  it('caps Gemini limits below the owner-confirmed account ceilings', () => {
    const cfg=resolveInferenceConfig({GEMINI_MAX_RPM:'9999',GEMINI_MAX_RPD:'9999',
      GEMINI_MAX_TPM:'9999999',GEMINI_MAX_TPD:'9999999'}).additionalProviders!.gemini;
    expect(cfg.limits).toEqual({rpm:12,rpd:400,tpm:200000,tpd:100000});
  });
  it('uses the Gemini Pacific day boundary without changing other provider windows', () => {
    const time=new Date('2026-11-30T07:30:00Z');
    expect(getWindowKeys(time,'gemini').dayKey).toBe('2026-11-29');
    expect(getWindowKeys(time,'groq').dayKey).toBe('2026-11-30');
  });
  it.each([
    'Review binary search: it works on any array. Correct that claim.',
    'Design a proof of the claim that the sum of integers is n*(n+1)/2 using induction.',
  ])('keeps self-contained technical questions general: %s', query => {
    expect(classifyIntent(query).subject).toBe('general');
    expect(classifyIntent('Explain how Ayush Raj used binary search in his project.').subject).toBe('ayush_raj');
  });
  it('respects an explicit Hindi request written in English',()=>{
    expect(detectLanguage('Explain binary search in Hindi.')).toBe('hi');
  });
  it('distinguishes configuration from an observed successful provider call', async()=>{
    const registry=new ProviderRegistry().register(new ExternalTextProvider('gemini',config().additionalProviders!.gemini));
    expect(registry.getLastSuccessAt('gemini')).toBeUndefined();
    expect((await registry.inspectAllMetadata())[0].healthStatus).toBe('degraded');
    registry.markSuccess('gemini');
    expect(registry.getLastSuccessAt('gemini')).toBeTypeOf('number');
    expect((await registry.inspectAllMetadata())[0].healthStatus).toBe('healthy');
  });
});
