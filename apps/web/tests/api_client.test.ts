import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AyushLMApiClient } from '../src/api/client';

describe('AyushLMApiClient', () => {
  let client: AyushLMApiClient;

  beforeEach(() => {
    client = new AyushLMApiClient('http://127.0.0.1:8787');
    vi.restoreAllMocks();
  });

  it('should stream Server-Sent Events (SSE) and terminate on [DONE]', async () => {
    const tokens: string[] = [];
    let isDone = false;

    // Mock streaming SSE response
    const ssePayload = [
      'data: {"choices":[{"delta":{"content":"Ayush"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":" Raj"}}]}\n\n',
      'data: [DONE]\n\n',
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

    await client.streamChat({
      messages: [{ role: 'user', content: 'Who are you?' }],
      onToken: (tok) => tokens.push(tok),
      onDone: () => {
        isDone = true;
      },
    });

    expect(tokens.join('')).toBe('Ayush Raj');
    expect(isDone).toBe(true);
  });

  it('should handle immediate JSON response (deterministic abstention fast-path)', async () => {
    const tokens: string[] = [];
    let isDone = false;

    const jsonBody = JSON.stringify({
      response: 'I only have access to verified public information regarding Ayush Raj.',
      citations: [],
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(jsonBody, {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      })
    );

    await client.streamChat({
      messages: [{ role: 'user', content: 'What is Ayush Raj bank account number?' }],
      onToken: (tok) => tokens.push(tok),
      onDone: () => {
        isDone = true;
      },
    });

    expect(tokens[0]).toContain('I only have access to verified public information');
    expect(isDone).toBe(true);
  });

  it('should handle client abort gracefully without throwing error', async () => {
    const controller = new AbortController();
    const tokens: string[] = [];
    let errorCalled = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      const err = new Error('The user aborted a request.');
      err.name = 'AbortError';
      return Promise.reject(err);
    });

    await client.streamChat({
      messages: [{ role: 'user', content: 'Long question' }],
      signal: controller.signal,
      onToken: (tok) => tokens.push(tok),
      onError: () => {
        errorCalled = true;
      },
    });

    // AbortError should be silently handled as clean user termination
    expect(errorCalled).toBe(false);
  });
});
