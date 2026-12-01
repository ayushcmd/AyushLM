import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MarkdownMessage } from '../src/utils/markdown';
import { MessageItem } from '../src/components/chat/MessageItem';
import { StudioSystem } from '../src/components/studio/StudioSystem';

describe('Rich Markdown Renderer, Adaptive Layout & 3-Provider Studio UI', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders headings, nested lists, GFM tables, fenced & streaming code blocks, and strips unsafe XSS URLs', async () => {
    const markdown = [
      '## Comparison Overview',
      '',
      '| Framework | Model | Cost |',
      '| :--- | :---: | ---: |',
      '| React | Client UI<br>SPA Library | **Free** |',
      '| Next.js | Fullstack | `Free` |',
      '',
      '1. Top item',
      '   - Nested bullet [Safe Docs](https://react.dev)',
      '2. Second item [XSS Link](javascript:alert(1))',
      '',
      '> Key takeaway note',
      '',
      '---',
      '',
      '```python',
      'def attention(q, k, v):',
      '    return q @ k.T',
    ].join('\n');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(MarkdownMessage, { content: markdown, isStreaming: true }));
    });

    expect(container.querySelector('h2')?.textContent).toBe('Comparison Overview');
    expect(container.querySelector('table.md-table')).toBeTruthy();
    expect(container.querySelectorAll('table.md-table th')).toHaveLength(3);
    expect(container.querySelectorAll('table.md-table tbody tr')).toHaveLength(2);
    expect(container.querySelectorAll('table.md-table td br').length).toBeGreaterThanOrEqual(1);
    expect(container.querySelector('ol.md-list-ordered')).toBeTruthy();
    expect(container.querySelector('ul.md-list-unordered')).toBeTruthy();
    expect(container.querySelector('blockquote.md-blockquote')?.textContent).toContain('Key takeaway note');
    expect(container.querySelector('hr.md-hr')).toBeTruthy();

    // Unclosed code fence still renders cleanly while streaming
    const pre = container.querySelector('pre code');
    expect(pre?.textContent).toContain('def attention(q, k, v):');

    // Safe link rendered, javascript: link neutralized
    const links = Array.from(container.querySelectorAll('a'));
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://react.dev');
    expect(container.textContent).toContain('XSS Link');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('uses adaptive bubble widths and assistant-prose layout inside MessageItem', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(MessageItem, {
          message: {
            id: 'm_table',
            conversationId: 'c1',
            role: 'assistant',
            content: '### Result\n\n| Metric | Value |\n|---|---|\n| CPI | 9.32 |',
            createdAt: Date.now(),
            sequence: 1,
            status: 'complete',
          },
        })
      );
    });

    expect(container.querySelector('.assistant-prose')).toBeTruthy();
    expect(container.querySelector('h3')?.textContent).toBe('Result');
    expect(container.querySelector('table.md-table')?.textContent).toContain('9.32');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('displays Gemini 3.8 Flash, Groq GPT-OSS 120B, Workers AI GLM 4.7 Flash neuron quota, and Gemini 3.8 Live voice in StudioSystem', async () => {
    const mockDashboard = {
      settings: {
        routing_mode: 'auto',
        fallback_enabled: true,
        allow_public_knowledge_external: true,
        allow_private_data_external: false,
        groq_enabled: true,
        groq_configured: true,
        groq_key_status: 'configured',
        gemini_enabled: true,
        gemini_model: 'gemini-3.8-flash',
        gemini_allow_public_knowledge: false,
        workers_ai_enabled: true,
        workers_ai_configured: true,
        workers_ai_model: '@cf/zai-org/glm-4.7-flash',
        workers_ai_allow_public_knowledge: false,
        workers_ai_daily_neuron_limit: 10000,
        groq_model: 'openai/gpt-oss-120b',
        groq_advanced_model: 'openai/gpt-oss-120b',
        groq_limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
        ollama_model: 'ayushlm-v1',
        local_dev_vars_hint: 'Configured',
      },
      providers: [
        {
          providerId: 'gemini',
          displayName: 'Google Gemini (gemini-3.8-flash)',
          executionMode: 'remote' as const,
          privacyClassification: 'external_restricted',
          defaultModel: 'gemini-3.8-flash',
          modelIds: ['gemini-3.8-flash'],
          enabled: true,
          configured: true,
          healthStatus: 'healthy' as const,
          last_latency_ms: 420,
          public_knowledge_allowed: false,
          remaining_capacity: { requests: 350, tokens: 88000, neurons: null },
        },
        {
          providerId: 'groq',
          displayName: 'Groq Cloud (GPT-OSS)',
          executionMode: 'remote' as const,
          privacyClassification: 'external_restricted',
          defaultModel: 'openai/gpt-oss-120b',
          modelIds: ['openai/gpt-oss-120b'],
          enabled: true,
          configured: true,
          healthStatus: 'healthy' as const,
          last_latency_ms: 610,
          public_knowledge_allowed: true,
          remaining_capacity: { requests: 895, tokens: 175000, neurons: null },
        },
        {
          providerId: 'workers_ai',
          displayName: 'Cloudflare Workers AI (GLM 4.7 Flash)',
          executionMode: 'remote' as const,
          privacyClassification: 'external_restricted',
          defaultModel: '@cf/zai-org/glm-4.7-flash',
          modelIds: ['@cf/zai-org/glm-4.7-flash'],
          enabled: true,
          configured: true,
          healthStatus: 'healthy' as const,
          last_latency_ms: 510,
          public_knowledge_allowed: false,
          day_usage: { dayKey: '2026-12-01', requests: 2, totalTokens: 600, neuronsUsed: 42.5 },
          remaining_capacity: { requests: null, tokens: null, neurons: 8957.5 },
        },
      ],
      usage: {
        dayKey: '2026-12-01',
        groqDayUsage: {
          requests: 5,
          inputTokens: 2000,
          outputTokens: 3000,
          totalTokens: 5000,
          remainingDailyRequests: 895,
          remainingDailyTokens: 175000,
          rateLimitHits: 0,
        },
        ollamaDayUsage: { requests: 0, totalTokens: 0 },
        telemetrySummary: {
          totalRequests: 10,
          fallbackCount: 1,
          deterministicBypassPct: 20,
          meanLatencyMs: 520,
        },
        byProvider: [],
      },
      privacy_policy: {
        private_knowledge_external_allowed: false,
        public_knowledge_external_approved: true,
        external_data_retention_note: 'Check ZDR settings',
      },
      voice: {
        enabled: true,
        configured: true,
        provider: 'gemini',
        model: 'gemini-3.8-live',
        eligible: true,
        eligibility_reason: 'ok',
        public_knowledge_allowed: false,
        private_data_allowed: false,
        knowledge_only: true,
        max_session_seconds: 300,
        idle_timeout_seconds: 30,
        max_concurrent_per_visitor: 1,
        active_sessions: 0,
        day_usage: { dayKey: '2026-12-01', requests: 0, totalTokens: 0 },
        last_error_category: null,
      },
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        const body = url.includes('/v1/admin/inference') ? mockDashboard : { status: 'healthy' };
        return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
      })
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(StudioSystem));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.textContent).toContain('gemini-3.8-flash');
    expect(container.textContent).toContain('openai/gpt-oss-120b');
    expect(container.textContent).toContain('@cf/zai-org/glm-4.7-flash');
    expect(container.textContent).toContain('gemini-3.8-live');
    expect(container.textContent).toContain('42.5 / 9,000');
    expect(container.textContent).toContain('8957.5 neurons');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
