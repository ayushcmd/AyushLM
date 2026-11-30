/** @vitest-environment jsdom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { onRequest, resolveUpstreamGatewayPath } from '../functions/api/[[path]]';
import { StudioSystem } from '../src/components/studio/StudioSystem';

describe('Phase 6 Same-Origin Pages Function Proxy & Groq-Only UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('allowlists only /health, /auth/*, and /v1/* paths and forwards cookies + SSE headers via Service Binding', async () => {
    expect(resolveUpstreamGatewayPath('https://ayushlm.pages.dev/api/health').allowed).toBe(true);
    expect(resolveUpstreamGatewayPath('https://ayushlm.pages.dev/api/auth/login').allowed).toBe(true);
    expect(resolveUpstreamGatewayPath('https://ayushlm.pages.dev/api/v1/chat/completions').allowed).toBe(true);
    expect(resolveUpstreamGatewayPath('https://ayushlm.pages.dev/api/secret/internal').allowed).toBe(false);

    const blocked = await onRequest({
      request: new Request('https://ayushlm.pages.dev/api/unknown/path'),
      env: {},
    });
    expect(blocked.status).toBe(404);

    let receivedRequest: Request | null = null;
    const mockBinding = {
      async fetch(req: Request | string) {
        receivedRequest = typeof req === 'string' ? new Request(req) : req;
        return new Response('data: {"ok":true}\n\n', {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream',
            'Set-Cookie': 'ayushlm_session=tok123; HttpOnly; Secure; SameSite=Lax',
          },
        });
      },
    };

    const res = await onRequest({
      request: new Request('https://ayushlm.pages.dev/api/auth/login', {
        method: 'POST',
        headers: { Origin: 'https://ayushlm.pages.dev' },
        body: JSON.stringify({ password: 'test' }),
      }),
      env: { AYUSHLM_API: mockBinding },
    });

    expect(res.status).toBe(200);
    expect(new URL(receivedRequest!.url).pathname).toBe('/auth/login');
    expect(receivedRequest!.headers.get('X-Forwarded-Host')).toBe('ayushlm.pages.dev');
    expect(res.headers.get('Cache-Control')).toContain('no-store');
  });

  it('renders Groq-only Studio controls cleanly without active Qwen options or Cloud Run copy when ollama_enabled is false', async () => {
    const dashboard = {
      settings: {
        environment: 'production',
        routing_mode: 'groq_only',
        fallback_enabled: true,
        allow_public_knowledge_external: true,
        allow_private_data_external: false,
        groq_enabled: true,
        groq_configured: true,
        groq_key_status: 'configured',
        ollama_enabled: false,
        groq_model: 'openai/gpt-oss-20b',
        groq_advanced_model: 'openai/gpt-oss-120b',
        groq_limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
        ollama_model: 'ayushlm-v1',
        local_dev_vars_hint: 'Configured via Wrangler Secrets',
      },
      providers: [
        {
          providerId: 'groq',
          displayName: 'Groq Cloud (GPT-OSS)',
          executionMode: 'remote',
          privacyClassification: 'external_restricted',
          capabilities: ['text_generation'],
          defaultModel: 'openai/gpt-oss-20b',
          modelIds: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
          enabled: true,
          healthStatus: 'healthy',
        },
      ],
      usage: {
        dayKey: '2026-11-25',
        groqDayUsage: {
          requests: 4,
          inputTokens: 400,
          outputTokens: 600,
          totalTokens: 1000,
          remainingDailyRequests: 896,
          remainingDailyTokens: 179000,
          rateLimitHits: 0,
        },
        ollamaDayUsage: { requests: 0, totalTokens: 0 },
        telemetrySummary: {
          totalRequests: 10,
          fallbackCount: 0,
          deterministicBypassPct: 60,
          meanLatencyMs: 210,
        },
        byProvider: [],
      },
      privacy_policy: {
        private_knowledge_external_allowed: false,
        public_knowledge_external_approved: true,
        external_data_retention_note: 'Check Groq Console Data Controls',
      },
    };

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(JSON.stringify(url.includes('/v1/admin/inference') ? dashboard : { status: 'healthy' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        )
      )
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(StudioSystem));
      await new Promise((r) => setTimeout(r, 40));
    });

    const text = container.textContent || '';
    expect(text).toContain('Unified Inference Specification');
    expect(text).toContain('Cloudflare Pages + Workers Free');
    expect(text).not.toContain('Google Cloud Run');
    expect(text).not.toContain('Prefer Local Qwen3');
    expect(text).not.toContain('Local-Only Strict Mode');
  });
});
