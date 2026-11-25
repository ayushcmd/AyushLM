import type { InferenceProvider, ChatMessage, InferenceOptions, InferenceResponse, StreamChunk } from './provider.js';

export class OllamaProvider implements InferenceProvider {
  name = 'ollama';
  private baseUrl: string;
  private defaultModel: string;

  constructor(options?: { baseUrl?: string; defaultModel?: string }) {
    this.baseUrl = options?.baseUrl || 'http://127.0.0.1:11434';
    this.defaultModel = options?.defaultModel || 'ayushlm-v1';
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  }

  async chat(messages: ChatMessage[], options?: InferenceOptions): Promise<InferenceResponse> {
    const url = `${this.baseUrl}/api/chat`;
    const model = options?.model || this.defaultModel;
    const startTime = Date.now();

    const payload = {
      model,
      messages,
      stream: false,
      think: options?.think ?? false,
      options: {
        num_ctx: options?.contextLength || 2048,
        num_predict: options?.maxTokens || 192,
        temperature: options?.temperature !== undefined ? options?.temperature : 0.3,
        top_p: options?.top_p !== undefined ? options?.top_p : 0.9,
        top_k: options?.top_k || 20,
        repeat_penalty: options?.repeat_penalty || 1.1,
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options?.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Ollama chat failed (${res.status}): ${errText}`);
    }

    const data: any = await res.json();
    let content = data?.message?.content || '';
    // Strip any lingering <think>...</think> blocks if present
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trimStart();

    return {
      content,
      role: data?.message?.role || 'assistant',
      finishReason: (data?.done_reason === 'length' ? 'length' : 'stop'),
      usage: {
        promptTokens: data?.prompt_eval_count || Math.round(JSON.stringify(messages).length / 4),
        completionTokens: data?.eval_count || Math.round(content.length / 4),
        totalTokens: (data?.prompt_eval_count || 0) + (data?.eval_count || 0),
      },
      durationMs: Date.now() - startTime,
    };
  }

  async *chatStream(messages: ChatMessage[], options?: InferenceOptions): AsyncIterable<StreamChunk> {
    const url = `${this.baseUrl}/api/chat`;
    const model = options?.model || this.defaultModel;

    const payload = {
      model,
      messages,
      stream: true,
      think: options?.think ?? false,
      options: {
        num_ctx: options?.contextLength || 2048,
        num_predict: options?.maxTokens || 192,
        temperature: options?.temperature !== undefined ? options?.temperature : 0.3,
        top_p: options?.top_p !== undefined ? options?.top_p : 0.9,
        top_k: options?.top_k || 20,
        repeat_penalty: options?.repeat_penalty || 1.1,
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: options?.signal,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Ollama streaming failed (${res.status}): ${errText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          try {
            const parsed = JSON.parse(trimmed);
            const chunkContent = parsed?.message?.content || '';
            const isDone = Boolean(parsed?.done);

            if (chunkContent || isDone) {
              yield {
                content: chunkContent,
                done: isDone,
                finishReason: isDone ? (parsed?.done_reason || 'stop') : undefined,
              };
            }
          } catch {
            // Ignore non-json chunk lines
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}

// Backward compatibility export
export const OllamaClient = OllamaProvider;
