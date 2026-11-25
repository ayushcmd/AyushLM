import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isRateLimited } from '../../../integrations/examples/nodejs/server-proxy.js';

describe('AyushLM Widget Security & Proxy Integration', () => {
  let originalWarn: typeof console.warn;
  let warnMock: any;

  beforeEach(() => {
    document.body.innerHTML = '';
    const existingStyle = document.getElementById('ayushlm-widget-styles');
    if (existingStyle) existingStyle.remove();

    originalWarn = console.warn;
    warnMock = vi.fn();
    console.warn = warnMock;

    // Load widget script into JSDOM environment
    const widgetPath = path.resolve(__dirname, '../../../integrations/widget/ayushlm-widget.js');
    const widgetCode = fs.readFileSync(widgetPath, 'utf-8');
    new Function('window', 'document', widgetCode)(window, document);
  });

  afterEach(() => {
    console.warn = originalWarn;
    vi.restoreAllMocks();
  });

  it('exposes window.AyushLMWidget and initializes with default proxy endpoint', () => {
    expect((window as any).AyushLMWidget).toBeDefined();
    const widget = (window as any).AyushLMWidget.init({
      endpoint: '/api/chat',
      title: 'AyushLM Assistant',
    });

    expect(widget).toBeDefined();
    expect(widget.options.endpoint).toBe('/api/chat');
    expect(document.querySelector('.ayushlm-widget-container')).toBeTruthy();
    expect(document.querySelector('.ayushlm-header-title')?.textContent).toBe('AyushLM Assistant');
  });

  it('strips client-side apiKey and emits security alert when apiKey is mistakenly passed', () => {
    const leakedKey = 'aylm_live_sample_forbidden_key_123';
    const widget = (window as any).AyushLMWidget.init({
      apiKey: leakedKey,
      endpoint: '/api/chat',
    });

    // 1. Must log security warning
    expect(warnMock).toHaveBeenCalled();
    const warningText = warnMock.mock.calls[0][0];
    expect(warningText).toContain('[AyushLM Security Warning]');
    expect(warningText).toContain('API keys must NEVER be exposed in client-side HTML');

    // 2. Must delete/strip apiKey from widget options
    expect(widget.options.apiKey).toBeUndefined();
    expect(widget.options['data-api-key']).toBeUndefined();
  });

  it('ensures client fetch never sends Authorization header and respects backend proxy endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'Content-Type': 'application/json' }),
      json: async () => ({
        choices: [{ message: { role: 'assistant', content: 'Grounded reply from proxy' } }],
      }),
    });
    global.fetch = fetchMock;

    const widget = (window as any).AyushLMWidget.init({
      endpoint: '/api/chat',
      apiKey: 'aylm_live_fake_key_should_be_stripped', // Accidentally passed
    });

    await widget.sendMessage('Tell me about Ayush Raj');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [fetchUrl, fetchOptions] = fetchMock.mock.calls[0];

    // Must call proxy endpoint
    expect(fetchUrl).toBe('/api/chat');

    // Must NEVER send Authorization header in client-side fetch
    expect(fetchOptions.headers['Authorization']).toBeUndefined();

    // Verify request payload conforms to OpenAI-compatible chat format
    const sentBody = JSON.parse(fetchOptions.body);
    expect(sentBody.stream).toBe(true);
    expect(sentBody.messages[sentBody.messages.length - 1].content).toBe('Tell me about Ayush Raj');
  });

  it('parses Server-Sent Events (SSE) streaming chunks and renders citations cleanly', async () => {
    const sseChunks = [
      'data: {"id":"1","choices":[{"delta":{"role":"assistant","content":"Ayush Raj "}}],"citations":[{"id":"edu-1","title":"IIT Patna Education"}]}\n\n',
      'data: {"id":"1","choices":[{"delta":{"content":"studies CSDA."}}]}\n\n',
      'data: [DONE]\n\n',
    ];

    let chunkIdx = 0;
    const mockStream = {
      getReader: () => ({
        read: async () => {
          if (chunkIdx < sseChunks.length) {
            const encoder = new TextEncoder();
            const value = encoder.encode(sseChunks[chunkIdx++]);
            return { done: false, value };
          }
          return { done: true, value: undefined };
        },
      }),
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      body: mockStream,
    });

    const widget = (window as any).AyushLMWidget.init({ endpoint: '/api/chat' });
    await widget.sendMessage('Where does Ayush study?');

    // Verify accumulated streaming response is rendered in DOM
    const assistantMessages = document.querySelectorAll('.ayushlm-message.assistant');
    const lastAssistant = assistantMessages[assistantMessages.length - 1];
    expect(lastAssistant.textContent).toContain('Ayush Raj studies CSDA.');

    // Verify citation box rendered
    const citationTag = document.querySelector('.ayushlm-citation-tag');
    expect(citationTag).toBeTruthy();
    expect(citationTag?.textContent).toBe('IIT Patna Education');
  });

  it('verifies Node.js server-proxy abuse rate limiter throttles excessive requests', () => {
    const testIp = '198.51.100.42';

    // Send 30 allowed requests
    for (let i = 0; i < 30; i++) {
      expect(isRateLimited(testIp)).toBe(false);
    }

    // 31st request should be rate-limited (abuse protection)
    expect(isRateLimited(testIp)).toBe(true);
  });
});
