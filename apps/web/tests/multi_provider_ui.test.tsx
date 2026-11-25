import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AyushLMApiClient } from '../src/api/client';
import { MessageItem } from '../src/components/chat/MessageItem';
import { StudioSystem } from '../src/components/studio/StudioSystem';

describe('Phase 5B Frontend Multi-Provider UI, Interrupted Stream & Studio Inference Controls', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('triggers onError cleanly instead of onDone when SSE emits an interrupted_stream error payload', async () => {
    const tokens: string[] = [];
    let gotError = '';
    let calledDone = false;

    const ssePayload = [
      'data: {"choices":[{"delta":{"content":"Partial sentence"}}]}\n\n',
      'data: {"error":{"message":"Provider connection dropped mid-stream","type":"interrupted_stream","retryable":true}}\n\n',
    ].join('');

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(ssePayload));
        controller.close();
      },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(stream, {
        headers: { 'Content-Type': 'text/event-stream' },
        status: 200,
      })
    );

    const client = new AyushLMApiClient('http://127.0.0.1:8787');
    await client.streamChat({
      messages: [{ role: 'user', content: 'Tell me about black holes' }],
      onToken: (tok) => tokens.push(tok),
      onError: (err) => {
        gotError = err.message;
      },
      onDone: () => {
        calledDone = true;
      },
    });

    expect(tokens.join('')).toBe('Partial sentence');
    expect(gotError).toContain('dropped mid-stream');
    expect(calledDone).toBe(false);
  });

  it('renders prominent Retry action on interrupted/error assistant messages', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const retrySpy = vi.fn();

    await act(async () => {
      root.render(
        React.createElement(MessageItem, {
          message: {
            id: 'm_err',
            conversationId: 'c1',
            role: 'assistant',
            content: 'Partial content\n\n*Response interrupted before completion.*',
            createdAt: Date.now(),
            sequence: 2,
            status: 'error',
            interrupted: true,
          },
          onRegenerate: retrySpy,
        })
      );
    });

    expect(container.textContent).toContain('Retry');
    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retry')
    );
    expect(retryBtn).toBeTruthy();
    retryBtn?.click();
    expect(retrySpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('loads and displays Owner Studio Inference Management controls cleanly without leaking keys', async () => {
    const mockDashboard = {
      settings: {
        routing_mode: 'auto',
        fallback_enabled: true,
        allow_public_knowledge_external: false,
        allow_private_data_external: false,
        groq_enabled: true,
        groq_configured: false,
        groq_key_status: 'not_configured',
        groq_model: 'openai/gpt-oss-20b',
        groq_advanced_model: 'openai/gpt-oss-120b',
        groq_limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
        ollama_model: 'ayushlm-v1',
        local_dev_vars_hint: 'Configure GROQ_API_KEY in apps/gateway/.dev.vars',
      },
      providers: [
        {
          providerId: 'ollama',
          displayName: 'Local / Self-Hosted Qwen3 (Ollama)',
          executionMode: 'local' as const,
          privacyClassification: 'self_hosted_local',
          capabilities: ['text_generation'],
          defaultModel: 'ayushlm-v1',
          modelIds: ['ayushlm-v1', 'qwen3:0.6b'],
          enabled: true,
          healthStatus: 'healthy' as const,
        },
        {
          providerId: 'groq',
          displayName: 'Groq Cloud (GPT-OSS)',
          executionMode: 'remote' as const,
          privacyClassification: 'external_restricted',
          capabilities: ['text_generation'],
          defaultModel: 'openai/gpt-oss-20b',
          modelIds: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
          enabled: false,
          healthStatus: 'unconfigured' as const,
        },
      ],
      usage: {
        dayKey: '2026-11-25',
        groqDayUsage: {
          requests: 0,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          remainingDailyRequests: 900,
          remainingDailyTokens: 180000,
          rateLimitHits: 0,
        },
        ollamaDayUsage: { requests: 12, totalTokens: 2400 },
        telemetrySummary: {
          totalRequests: 12,
          fallbackCount: 0,
          deterministicBypassPct: 66.7,
          meanLatencyMs: 280,
        },
        byProvider: [],
      },
      privacy_policy: {
        private_knowledge_external_allowed: false,
        public_knowledge_external_approved: false,
        external_data_retention_note: 'Check ZDR settings',
      },
    };

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v1/admin/inference')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockDashboard), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ status: 'healthy' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(StudioSystem));
    });
    // Allow useEffect microtasks to settle
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.textContent).toContain('Inference Routing & External Privacy Policy');
    expect(container.textContent).toContain('Groq Key: Not Configured');
    expect(container.textContent).toContain('Private Data: Never External');
    expect(container.textContent).toContain('66.7%');
    expect(container.textContent).toContain('Save Inference Settings');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
