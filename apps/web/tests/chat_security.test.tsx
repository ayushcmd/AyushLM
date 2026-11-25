import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageItem } from '../src/components/chat/MessageItem';
import { AyushLMApiClient } from '../src/api/client';

describe('Frontend Browser Security, XSS Defense & Streaming Client', () => {
  it('renders XSS payloads and dangerous javascript: URIs strictly as inert escaped text', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const xssContent = [
      'Hello <script>window.__xss=1</script>',
      '<img src=x onerror="window.__xss=2" />',
      '[click](javascript:alert(1))',
    ].join('\n\n');

    await act(async () => {
      root.render(
        React.createElement(MessageItem, {
          message: {
            id: 'm1',
            conversationId: 'c1',
            role: 'assistant',
            content: xssContent,
            createdAt: Date.now(),
            sequence: 1,
            status: 'complete',
            latencyMs: 1450,
            firstTokenMs: 180,
          },
        })
      );
    });

    expect((window as any).__xss).toBeUndefined();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    // Should display TTFT and total duration distinctly when total > 800ms
    expect(container.textContent).toContain('TTFT 0.18s • 1.45s');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('forwards multi-turn ordered messages and optional temperature/max_tokens to /v1/chat/completions', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Verified response' } }],
          ayushlm_metadata: { sources: [{ id: 'education-education', title: 'Education', category: 'education' }] },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const client = new AyushLMApiClient('http://localhost:8787');
    let out = '';
    let gotCitations = 0;

    await client.streamChat({
      messages: [
        { role: 'user', content: 'Who is Ayush Raj?' },
        { role: 'assistant', content: 'Ayush Raj is a CSDA student.' },
        { role: 'user', content: 'Tell me more about him.' },
      ],
      temperature: 0.2,
      maxTokens: 160,
      onToken: (t) => { out += t; },
      onCitations: (c) => { gotCitations = c.length; },
    });

    expect(out).toBe('Verified response');
    expect(gotCitations).toBe(1);
    const [, init] = fetchMock.mock.calls[0];
    const parsedBody = JSON.parse(init.body);
    expect(parsedBody.messages).toHaveLength(3);
    expect(parsedBody.messages[2].content).toBe('Tell me more about him.');
    expect(parsedBody.temperature).toBe(0.2);
    expect(parsedBody.max_tokens).toBe(160);

    vi.unstubAllGlobals();
  });
});
