import {
  ProviderError,
  type InferenceProvider,
  type ChatMessage,
  type InferenceOptions,
  type InferenceResponse,
  type StreamChunk,
} from './provider.js';
import type { ProviderMetadata } from './capabilities.js';

export class OllamaProvider implements InferenceProvider {
  readonly name = 'ollama';
  readonly capabilities = ['text_generation' as const];
  private baseUrl: string;
  private defaultModel: string;
  private timeoutMs: number;

  constructor(options?: { baseUrl?: string; defaultModel?: string; timeoutMs?: number }) {
    this.baseUrl = options?.baseUrl || 'http://127.0.0.1:11434';
    this.defaultModel = options?.defaultModel || 'ayushlm-v1';
    this.timeoutMs = options?.timeoutMs || 45000;
  }

  getMetadata(): ProviderMetadata {
    return {
      providerId: 'ollama',
      displayName: 'Local / Self-Hosted Qwen3 (Ollama)',
      modelIds: [this.defaultModel, 'qwen3:0.6b'],
      defaultModel: this.defaultModel,
      capabilities: ['text_generation'],
      implementedCapabilities: ['text_generation'],
      enabled: true,
      executionMode: 'local',
      streamingSupported: true,
      privacyClassification: 'self_hosted_local',
      contextLimitTokens: 2048,
      maxOutputTokens: 512,
      timeoutMs: this.timeoutMs,
      healthStatus: 'healthy',
      rateLimits: { rpm: 120, rpd: 50000, tpm: 100000, tpd: 5000000 },
      costPolicy: {
        tier: 'self_hosted_free',
        paidUsageEnabled: false,
        budgetSafetyMarginPct: 0,
      },
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${this.baseUrl}/api/tags`, { method: 'GET', signal: controller.signal });
      clearTimeout(t);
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

    let res: Response;
    const timeoutController = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, options?.timeoutMs || this.timeoutMs);
    const onCallerAbort = () => timeoutController.abort();
    options?.signal?.addEventListener('abort', onCallerAbort, { once: true });

    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: timeoutController.signal,
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new ProviderError({
          providerId: 'ollama',
          category: res.status >= 500 ? 'server_error' : 'model_unavailable',
          message: `Ollama chat failed (${res.status}): ${errText}`,
          statusCode: res.status,
          retryable: true,
        });
      }

      const data: any = await res.json();
      let content = data?.message?.content || '';
      content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trimStart();

      return {
        content,
        role: data?.message?.role || 'assistant',
        finishReason: data?.done_reason === 'length' ? 'length' : 'stop',
        providerId: 'ollama',
        modelId: model,
        usage: {
          promptTokens: data?.prompt_eval_count || Math.round(JSON.stringify(messages).length / 4),
          completionTokens: data?.eval_count || Math.round(content.length / 4),
          totalTokens: (data?.prompt_eval_count || 0) + (data?.eval_count || 0),
        },
        durationMs: Date.now() - startTime,
      };
    } catch (err: any) {
      if (err instanceof ProviderError) throw err;
      if (err?.name === 'AbortError') {
        const cancelled = Boolean(options?.signal?.aborted && !timedOut);
        throw new ProviderError({
          providerId: 'ollama',
          category: cancelled ? 'aborted' : 'timeout',
          message: cancelled ? 'Ollama request cancelled.' : 'Ollama request timed out.',
          retryable: !cancelled,
        });
      }
      throw new ProviderError({
        providerId: 'ollama',
        category: 'network_error',
        message: `Ollama unavailable: ${err?.message || 'Connection failed'}`,
        retryable: true,
      });
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onCallerAbort);
    }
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

    const timeoutController = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      timeoutController.abort();
    }, options?.timeoutMs || this.timeoutMs);
    const onCallerAbort = () => timeoutController.abort();
    options?.signal?.addEventListener('abort', onCallerAbort, { once: true });

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: timeoutController.signal,
      });
    } catch (err: any) {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onCallerAbort);
      const cancelled = Boolean(options?.signal?.aborted && !timedOut);
      throw new ProviderError({
        providerId: 'ollama',
        category: err?.name === 'AbortError' ? (cancelled ? 'aborted' : 'timeout') : 'network_error',
        message: cancelled ? 'Ollama stream cancelled.' : `Ollama stream connection failed: ${err?.message || 'Error'}`,
        retryable: !cancelled,
      });
    }

    if (!res.ok || !res.body) {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onCallerAbort);
      const errText = await res.text().catch(() => '');
      throw new ProviderError({
        providerId: 'ollama',
        category: res.status >= 500 ? 'server_error' : 'network_error',
        message: `Ollama streaming failed (${res.status}): ${errText}`,
        statusCode: res.status,
        retryable: true,
      });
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
                providerId: 'ollama',
                modelId: model,
                usage: isDone
                  ? {
                      promptTokens: parsed?.prompt_eval_count || 0,
                      completionTokens: parsed?.eval_count || 0,
                      totalTokens: (parsed?.prompt_eval_count || 0) + (parsed?.eval_count || 0),
                    }
                  : undefined,
              };
            }
          } catch {
            // Ignore non-json chunk lines
          }
        }
      }
    } catch (streamErr: any) {
      if (streamErr instanceof ProviderError) throw streamErr;
      const cancelled = Boolean(options?.signal?.aborted && !timedOut);
      throw new ProviderError({
        providerId: 'ollama',
        category: streamErr?.name === 'AbortError' ? (cancelled ? 'aborted' : 'timeout') : 'network_error',
        message: cancelled ? 'Ollama stream cancelled.' : `Ollama stream interrupted: ${streamErr?.message || 'Read error'}`,
        retryable: !cancelled,
      });
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onCallerAbort);
      reader.releaseLock();
    }
  }
}

// Backward compatibility export
export const OllamaClient = OllamaProvider;
