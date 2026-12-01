import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import { resolveInferenceConfig } from '../src/config/inferenceConfig.js';
import { planHybridResponse } from '../src/intelligence/router.js';
import { executeWithFallback } from '../src/inference/fallback.js';
import { ProviderError, type InferenceProvider } from '../src/inference/provider.js';
import { ProviderRegistry } from '../src/inference/registry.js';
import { APPLICATION_IDENTITY } from '../src/identity/config.js';
import type { DatabaseQuerier } from '../src/retrieval/engine.js';
import app from '../src/index.js';
import { csrfProtectionMiddleware } from '../src/middleware/csrf.js';

function createMockDb(records: any[]): DatabaseQuerier {
  return {
    async query<T = any>(sql: string): Promise<T[]> {
      const lower = sql.toLowerCase();
      if (lower.includes('from knowledge_records')) {
        return records as T[];
      }
      if (lower.includes('from inference_settings')) {
        return [
          {
            routing_mode: 'prefer_groq',
            fallback_enabled: 1,
            allow_public_knowledge_external: 1,
            allow_private_external: 0,
            groq_enabled: 1,
            ollama_enabled: 0,
            groq_model: 'openai/gpt-oss-20b',
            groq_advanced_model: 'openai/gpt-oss-120b',
            groq_rpm_limit: 30,
            groq_rpd_limit: 1000,
            groq_tpm_limit: 8000,
            groq_tpd_limit: 200000,
          } as T,
        ];
      }
      return [];
    },
  };
}

describe('Phase 6 Groq-Only Production Intelligence & Privacy Boundaries', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces Groq-only configuration in production even if routing hints request Qwen/local_only', () => {
    const prodCfg = resolveInferenceConfig(
      {
        ENVIRONMENT: 'production',
        OLLAMA_ENABLED: 'true',
        INFERENCE_ROUTING: 'local_only',
        GROQ_API_KEY: 'gsk_test_prod_key_1234567890123',
        GROQ_ALLOW_PRIVATE_DATA: 'true',
        GROQ_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      },
      { routing_mode: 'prefer_qwen', ollama_enabled: 1 }
    );

    expect(prodCfg.isProduction).toBe(true);
    expect(prodCfg.ollamaEnabled).toBe(false);
    expect(prodCfg.routingMode).toBe('groq_only');
    expect(prodCfg.allowPrivateDataExternal).toBe(false);
    expect(prodCfg.allowPublicKnowledgeExternal).toBe(true);
    expect(APPLICATION_IDENTITY.foundationModel).toContain('Groq GPT-OSS');
  });

  it('routes general and approved public queries on Groq 20B with 120B fallback cleanly without Ollama', async () => {
    const db = createMockDb([
      {
        id: 'pub_authbridge_1',
        source_id: 'src_tech',
        title: 'AuthBridge SSO Architecture',
        heading_path: 'Projects > AuthBridge',
        category: 'technical',
        content: 'AuthBridge is an OAuth/OIDC SSO broker designed and built by Ayush Raj using edge verification.',
        visibility: 'public',
        updated_at: '2026-11-25T00:00:00Z',
        tags_text: 'authbridge sso architecture',
        aliases_text: 'authbridge',
      },
    ]);

    const cfg = resolveInferenceConfig(
      {
        ENVIRONMENT: 'production',
        OLLAMA_ENABLED: 'false',
        GROQ_API_KEY: 'gsk_test_prod_key_1234567890123',
        GROQ_MODEL: 'openai/gpt-oss-20b',
        GROQ_ADVANCED_MODEL: 'openai/gpt-oss-120b',
        GROQ_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      },
      {
        routing_mode: 'prefer_groq',
        allow_public_knowledge_external: 1,
        ollama_enabled: 0,
      }
    );

    // Owner asking about a public project architecture -> must STILL be allowed on Groq (zero private data)
    const ownerPublicPlan = await planHybridResponse({
      messages: [{ role: 'user', content: 'Explain how AuthBridge SSO architecture works in detail' }],
      allowedVisibility: ['public', 'private'],
      isOwnerMode: true,
      db,
      config: cfg,
    });

    expect(ownerPublicPlan.route).toBe('ROUTE_C_GROUNDED_RAG');
    expect(ownerPublicPlan.policyRoute).toBe('ROUTE_D_EXTERNAL_GROQ_RAG');
    expect(ownerPublicPlan.primaryTarget?.providerId).toBe('groq');
    expect(ownerPublicPlan.primaryTarget?.modelId).toBe('openai/gpt-oss-120b');
    expect(ownerPublicPlan.fallbackTarget?.providerId).toBe('groq');
    expect(ownerPublicPlan.fallbackTarget?.modelId).toBe('openai/gpt-oss-20b');
  });

  it('never leaks private records to Groq and serves deterministic D1 summary + Privacy Boundary Notice when Ollama is off', async () => {
    const db = createMockDb([
      {
        id: 'priv_marks_1',
        source_id: 'src_priv',
        title: 'Private Academic Note',
        heading_path: 'Education > Private Note',
        category: 'academic',
        content: 'Private CBSE Board examination note: Class 10 Science score and internal reflection.',
        visibility: 'private',
        updated_at: '2026-11-25T00:00:00Z',
        tags_text: 'private cbse board reflection compare',
        aliases_text: 'class 10 private reflection',
      },
    ]);

    const cfg = resolveInferenceConfig(
      {
        ENVIRONMENT: 'production',
        OLLAMA_ENABLED: 'false',
        GROQ_API_KEY: 'gsk_test_prod_key_1234567890123',
        GROQ_MODEL: 'openai/gpt-oss-20b',
        GROQ_ADVANCED_MODEL: 'openai/gpt-oss-120b',
        GROQ_ALLOW_PUBLIC_KNOWLEDGE: 'true',
      },
      {
        routing_mode: 'prefer_groq',
        allow_public_knowledge_external: 1,
        ollama_enabled: 0,
      }
    );

    const privPlan = await planHybridResponse({
      messages: [{ role: 'user', content: "Summarize and explain Ayush's private Class 10 CBSE board reflection in detail" }],
      allowedVisibility: ['public', 'private'],
      isOwnerMode: true,
      db,
      config: cfg,
    });

    expect(privPlan.primaryTarget).toBeUndefined();
    expect(privPlan.deterministicText).toContain('Privacy Boundary Notice');
    expect(privPlan.deterministicText).toContain('Private Academic Note');
    expect(privPlan.planMeta.foundationModel).toBe('d1-privacy-summary');
  });

  it('does not burn alternate Groq model quota on rate_limit or auth_error, only on transient model errors', async () => {
    let attempts = 0;
    const mockGroq: InferenceProvider = {
      name: 'groq',
      capabilities: ['text_generation'],
      async isAvailable() {
        return true;
      },
      async chat() {
        attempts++;
        throw new ProviderError({
          providerId: 'groq',
          category: 'rate_limit',
          message: 'Groq 429 rate limited',
          statusCode: 429,
          retryable: true,
        });
      },
      async *chatStream() {
        yield { content: '', done: true, finishReason: 'stop' };
      },
    };

    const cfg = resolveInferenceConfig({ ENVIRONMENT: 'production', GROQ_API_KEY: 'gsk_test_key_1234567890123' }, null);
    const registry = new ProviderRegistry().register(mockGroq);

    await expect(
      executeWithFallback({
        registry,
        db: null,
        config: cfg,
        primary: { providerId: 'groq', modelId: 'openai/gpt-oss-20b', options: {}, routingReason: 'primary' },
        fallback: { providerId: 'groq', modelId: 'openai/gpt-oss-120b', options: {}, routingReason: 'alt' },
        messages: [{ role: 'user', content: 'Hello' }],
        privacyContext: {
          containsPrivateKnowledge: false,
          containsApprovedPublicKnowledge: false,
          isOwnerConversation: false,
          hasPrivateOrPersonalHistory: false,
          isGeneralConversation: true,
        },
        route: 'ROUTE_F_GENERAL_LLM',
        policyRoute: 'ROUTE_F_GENERAL_CONVERSATION',
      })
    ).rejects.toThrow(/429/);

    expect(attempts).toBe(1);
  });

  it('enforces production CORS allowlist, reports Groq-only /v1/models without Ollama, and accepts Pages X-Forwarded-Host CSRF', async () => {
    const dbMock = {
      async batch(stmts: any[]) {
        return Promise.all(stmts.map((s) => (typeof s.all === 'function' ? s.all() : { results: [] })));
      },
      prepare(sql: string) {
        return {
          bind() {
            return this;
          },
          async all() {
            if (sql.includes('inference_settings')) {
              return {
                results: [
                  {
                    routing_mode: 'prefer_groq',
                    fallback_enabled: 1,
                    allow_public_knowledge_external: 1,
                    allow_private_external: 0,
                    groq_enabled: 1,
                    ollama_enabled: 0,
                    groq_model: 'openai/gpt-oss-20b',
                    groq_advanced_model: 'openai/gpt-oss-120b',
                  },
                ],
              };
            }
            return { results: [] };
          },
          async first() {
            return null;
          },
          async run() {
            return { success: true };
          },
        };
      },
    };

    const prodEnv: any = {
      DB: dbMock,
      ENVIRONMENT: 'production',
      OLLAMA_ENABLED: 'false',
      GROQ_ENABLED: 'true',
      GROQ_API_KEY: 'gsk_valid_prod_key_1234567890123',
      GROQ_MODEL: 'openai/gpt-oss-20b',
      GROQ_ADVANCED_MODEL: 'openai/gpt-oss-120b',
      ALLOWED_ORIGINS: 'https://ayushlm.pages.dev',
    };

    const mockExecCtx = { waitUntil: () => {}, passThroughOnException: () => {}, props: {} } as any;

    const allowedRes = await app.request(
      '/v1/models',
      { method: 'GET', headers: { Origin: 'https://ayushlm.pages.dev' } },
      prodEnv,
      mockExecCtx
    );
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get('Access-Control-Allow-Origin')).toBe('https://ayushlm.pages.dev');
    const modelsJson: any = await allowedRes.json();
    expect(modelsJson.data.map((m: any) => m.id)).toEqual([
      'ayushlm-v1',
      'openai/gpt-oss-20b',
      'openai/gpt-oss-120b',
    ]);
    expect(modelsJson.data[0].active_provider).toBe('groq');

    const blockedCors = await app.request(
      '/health',
      { method: 'GET', headers: { Origin: 'https://evil-attacker.example' } },
      prodEnv,
      mockExecCtx
    );
    expect(blockedCors.headers.get('Access-Control-Allow-Origin')).toBeNull();

    // Verify CSRF middleware trusts Pages proxy same-origin X-Forwarded-Host
    const csrfApp = new Hono();
    csrfApp.use('*', csrfProtectionMiddleware as any);
    csrfApp.post('/v1/admin/test', (c) => c.json({ ok: true }));

    const csrfOk = await csrfApp.request('/v1/admin/test', {
      method: 'POST',
      headers: {
        Cookie: 'ayushlm_session=ayush_sess_test_token',
        Origin: 'https://ayushlm.pages.dev',
        Host: 'ayushlm-api.workers.dev',
        'X-Forwarded-Host': 'ayushlm.pages.dev',
        'Sec-Fetch-Site': 'same-origin',
      },
    });
    expect(csrfOk.status).toBe(200);
  });
});
