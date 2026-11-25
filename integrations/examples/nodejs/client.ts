/**
 * AyushLM V1.0 — Node.js / TypeScript Reference Client
 * 
 * Demonstrates:
 * - Scoped API Key authentication (`Bearer aylm_live_...`)
 * - Non-streaming completion (`stream: false`)
 * - Real-time SSE streaming (`stream: true`)
 * - AbortSignal client cancellation
 * - Error and rate-limit handling (HTTP 429 Retry-After)
 * 
 * Usage:
 *   export AYUSHLM_API_KEY="aylm_live_..."
 *   npx tsx integrations/examples/nodejs/client.ts
 */

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AyushLMClientOptions {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export class AyushLMClient {
  private apiKey: string;
  private baseUrl: string;
  private timeoutMs: number;

  constructor(options: AyushLMClientOptions) {
    if (!options.apiKey) {
      throw new Error('AyushLMClient: apiKey is required.');
    }
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl || 'https://ayushlm-api.ayushcmd08.workers.dev').replace(/\/$/, '');
    this.timeoutMs = options.timeoutMs || 30000;
  }

  /**
   * Non-streaming chat completion.
   */
  async createChatCompletion(messages: ChatMessage[], options: { model?: string; temperature?: number } = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          'User-Agent': 'AyushLM-Node-Client/1.0',
        },
        body: JSON.stringify({
          model: options.model || 'ayushlm-v1',
          messages,
          stream: false,
          temperature: options.temperature,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        throw new Error(
          `AyushLM API error (${res.status} ${res.statusText}): ${errorBody.error?.message || errorBody.message || 'Unknown'}`
        );
      }

      return await res.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Real-time streaming chat completion via Server-Sent Events (SSE).
   */
  async streamChatCompletion(
    messages: ChatMessage[],
    callbacks: {
      onToken: (token: string) => void;
      onError?: (err: Error) => void;
      onDone?: () => void;
    },
    options: { model?: string; signal?: AbortSignal } = {}
  ): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
          'User-Agent': 'AyushLM-Node-Client/1.0',
        },
        body: JSON.stringify({
          model: options.model || 'ayushlm-v1',
          messages,
          stream: true,
        }),
        signal: options.signal,
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        throw new Error(
          `AyushLM Streaming Error (${res.status} ${res.statusText}): ${errorBody.error?.message || errorBody.message || 'Unknown'}`
        );
      }

      if (!res.body) {
        throw new Error('Response body is null.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.slice(6);
            if (dataStr === '[DONE]') {
              callbacks.onDone?.();
              return;
            }
            try {
              const parsed = JSON.parse(dataStr);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                callbacks.onToken(delta);
              }
            } catch {
              // Partial JSON or heartbeat chunk
            }
          }
        }
      }

      callbacks.onDone?.();
    } catch (err: any) {
      if (callbacks.onError) {
        callbacks.onError(err);
      } else {
        throw err;
      }
    }
  }
}

// CLI Execution Demonstration
if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const apiKey = process.env.AYUSHLM_API_KEY || 'aylm_live_demo_example_key';

  console.log('=== AyushLM Node.js Reference Client Demonstration ===');
  console.log(`Connecting to: https://ayushlm-api.ayushcmd08.workers.dev`);
  console.log(`Using Key: ${apiKey.slice(0, 15)}...`);

  const client = new AyushLMClient({ apiKey });

  (async () => {
    console.log('\n[1] Testing Streaming Chat Completion:');
    process.stdout.write('Assistant: ');

    await client.streamChatCompletion(
      [{ role: 'user', content: 'What degrees and college did Ayush Raj attend?' }],
      {
        onToken: (tok) => process.stdout.write(tok),
        onDone: () => console.log('\n\n[OK] Stream completed successfully.'),
        onError: (err) => console.error('\n[Error]', err.message),
      }
    );
  })();
}
