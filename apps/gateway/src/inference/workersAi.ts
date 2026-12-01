import {
  ProviderError,
  type ChatMessage,
  type InferenceOptions,
  type InferenceProvider,
  type InferenceResponse,
  type InferenceUsage,
  type StreamChunk,
} from './provider.js';
import type { ProviderMetadata } from './capabilities.js';

export const DEFAULT_WORKERS_AI_MODEL = '@cf/zai-org/glm-4.7-flash';
export const WORKERS_AI_DAILY_NEURON_LIMIT = 10000;

export interface WorkersAiBinding {
  run: (model: string, input: Record<string, unknown>, options?: Record<string, unknown>) => Promise<unknown>;
}

export interface WorkersAiProviderConfig {
  binding?: WorkersAiBinding;
  model?: string;
  enabled?: boolean;
  allowPublicKnowledge?: boolean;
  dailyNeuronLimit?: number;
  timeoutMs?: number;
  rateLimits?: {
    rpm: number;
    rpd: number;
    tpm: number;
    tpd: number;
  };
}

/**
 * Estimates Cloudflare Workers AI neuron consumption for GLM 4.7 Flash.
 * Verified catalog pricing: $0.0605 / 1M input tokens and $0.40 / 1M output tokens
 * at $0.011 / 1,000 neurons (~5.5 neurons / 1K input tokens, ~36.36 neurons / 1K output tokens).
 */
export function estimateWorkersAiNeurons(
  _modelId: string,
  inputTokens: number,
  outputTokens: number
): number {
  const safeIn = Math.max(0, inputTokens);
  const safeOut = Math.max(0, outputTokens);
  const inputNeurons = (safeIn * 0.0605) / 0.011 / 1000;
  const outputNeurons = (safeOut * 0.4) / 0.011 / 1000;
  return Math.max(1, Math.round((inputNeurons + outputNeurons) * 1000) / 1000);
}

function parseWorkersAiJsonResponse(data: any): {
  content: string;
  finishReason: 'stop' | 'length' | 'error';
  usage?: InferenceUsage;
} {
  const choice = data?.choices?.[0];
  let content: unknown =
    choice?.message?.content ?? data?.response ?? data?.result?.response ?? '';
  if (typeof content !== 'string') content = '';
  const clean = (content as string).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const rawFinish = choice?.finish_reason ?? data?.finish_reason;
  const finishReason: 'stop' | 'length' | 'error' = rawFinish === 'length' ? 'length' : 'stop';
  const rawUsage = data?.usage ?? data?.result?.usage;
  const reasoningTokens =
    rawUsage?.completion_tokens_details?.reasoning_tokens ?? rawUsage?.reasoning_tokens;
  const usage: InferenceUsage | undefined = rawUsage
    ? {
        promptTokens: rawUsage.prompt_tokens || 0,
        completionTokens: rawUsage.completion_tokens || 0,
        reasoningTokens: typeof reasoningTokens === 'number' ? reasoningTokens : undefined,
        totalTokens:
          rawUsage.total_tokens ||
          (rawUsage.prompt_tokens || 0) + (rawUsage.completion_tokens || 0),
      }
    : undefined;
  return { content: clean, finishReason, usage };
}

function extractStreamDelta(payload: any): {
  content: string;
  done: boolean;
  finishReason?: string;
  usage?: InferenceUsage;
} {
  if (payload?.error) {
    throw new ProviderError({
      providerId: 'workers_ai',
      category: 'server_error',
      message: 'Cloudflare Workers AI returned a stream error.',
      retryable: true,
    });
  }
  const choice = payload?.choices?.[0];
  const deltaContent =
    typeof choice?.delta?.content === 'string'
      ? choice.delta.content
      : typeof payload?.response === 'string'
        ? payload.response
        : '';
  const finishReason = choice?.finish_reason || payload?.finish_reason || undefined;
  const reasoningTokens =
    payload?.usage?.completion_tokens_details?.reasoning_tokens ?? payload?.usage?.reasoning_tokens;
  const usage: InferenceUsage | undefined = payload?.usage
    ? {
        promptTokens: payload.usage.prompt_tokens || 0,
        completionTokens: payload.usage.completion_tokens || 0,
        reasoningTokens: typeof reasoningTokens === 'number' ? reasoningTokens : undefined,
        totalTokens:
          payload.usage.total_tokens ||
          (payload.usage.prompt_tokens || 0) + (payload.usage.completion_tokens || 0),
      }
    : undefined;
  return {
    content: deltaContent,
    done: Boolean(finishReason),
    finishReason,
    usage,
  };
}

function classifyWorkersAiError(err: any, timedOut: boolean, callerAborted: boolean): ProviderError {
  if (err instanceof ProviderError) return err;
  if (callerAborted) {
    return new ProviderError({
      providerId: 'workers_ai',
      category: 'aborted',
      message: 'Request cancelled by caller.',
      retryable: false,
    });
  }
  if (timedOut) {
    return new ProviderError({
      providerId: 'workers_ai',
      category: 'timeout',
      message: 'Cloudflare Workers AI request timed out.',
      retryable: true,
    });
  }
  const msg = String(err?.message || err || '');
  const status = typeof err?.status === 'number' ? err.status : undefined;
  if (status === 429 || /rate limit|neuron|quota|capacity|too many/i.test(msg)) {
    return new ProviderError({
      providerId: 'workers_ai',
      category: 'rate_limit',
      message: 'Cloudflare Workers AI free-tier capacity limit reached.',
      statusCode: 429,
      retryable: true,
    });
  }
  if (status === 401 || status === 403 || /unauthorized|forbidden|permission/i.test(msg)) {
    return new ProviderError({
      providerId: 'workers_ai',
      category: 'auth_error',
      message: 'Cloudflare Workers AI binding authorization failed.',
      statusCode: status || 403,
      retryable: false,
    });
  }
  if (status === 404 || /model.*not found|unavailable/i.test(msg)) {
    return new ProviderError({
      providerId: 'workers_ai',
      category: 'model_unavailable',
      message: 'Cloudflare Workers AI model unavailable.',
      statusCode: status || 404,
      retryable: true,
    });
  }
  return new ProviderError({
    providerId: 'workers_ai',
    category: 'server_error',
    message: `Cloudflare Workers AI inference error: ${msg || 'Unknown error'}`,
    statusCode: status || 500,
    retryable: true,
  });
}

/**
 * Cloudflare Workers AI inference adapter using the native `env.AI` binding
 * for `@cf/zai-org/glm-4.7-flash` without requiring external API keys.
 */
export class WorkersAiProvider implements InferenceProvider {
  readonly name = 'workers_ai';
  readonly capabilities = ['text_generation' as const];
  private binding?: WorkersAiBinding;
  private model: string;
  private enabled: boolean;
  private allowPublicKnowledge: boolean;
  private dailyNeuronLimit: number;
  private timeoutMs: number;
  private rateLimits: { rpm: number; rpd: number; tpm: number; tpd: number };

  constructor(config: WorkersAiProviderConfig = {}) {
    this.binding = config.binding;
    this.model = config.model || DEFAULT_WORKERS_AI_MODEL;
    this.enabled = config.enabled ?? Boolean(this.binding);
    this.allowPublicKnowledge = Boolean(config.allowPublicKnowledge);
    this.dailyNeuronLimit = config.dailyNeuronLimit || WORKERS_AI_DAILY_NEURON_LIMIT;
    this.timeoutMs = config.timeoutMs || 25000;
    this.rateLimits = config.rateLimits || { rpm: 60, rpd: 1000, tpm: 100000, tpd: 500000 };
  }

  getMetadata(): ProviderMetadata {
    const isBound = Boolean(this.binding);
    return {
      providerId: 'workers_ai',
      displayName: 'Cloudflare Workers AI (GLM 4.7 Flash)',
      modelIds: [this.model],
      defaultModel: this.model,
      capabilities: ['text_generation'],
      implementedCapabilities: ['text_generation'],
      enabled: this.enabled && isBound,
      executionMode: 'remote',
      streamingSupported: true,
      privacyClassification: 'external_restricted',
      contextLimitTokens: 131072,
      maxOutputTokens: 4096,
      timeoutMs: this.timeoutMs,
      healthStatus: !isBound ? 'unconfigured' : this.enabled ? 'healthy' : 'disabled',
      rateLimits: this.rateLimits,
      costPolicy: {
        tier: 'external_free_tier',
        paidUsageEnabled: false,
        budgetSafetyMarginPct: 10,
      },
      neuronBudgetDaily: this.dailyNeuronLimit,
      publicKnowledgeApproved: this.allowPublicKnowledge,
    };
  }

  async isAvailable(): Promise<boolean> {
    return Boolean(this.binding) && this.enabled;
  }

  private buildInput(messages: ChatMessage[], stream: boolean, options?: InferenceOptions): Record<string, unknown> {
    const requestedMax = options?.maxTokens;
    const boundedMaxTokens =
      requestedMax && requestedMax <= 350
        ? requestedMax
        : Math.min(Math.max(requestedMax || 1600, 1400), 4096);
    const useReasoning = options?.reasoningEffort === 'high';
    return {
      messages,
      stream,
      max_tokens: boundedMaxTokens,
      temperature: options?.temperature !== undefined ? Math.min(Math.max(options.temperature, 0), 2) : 0.4,
      top_p: options?.top_p !== undefined ? Math.min(Math.max(options.top_p, 0), 1) : 0.92,
      ...(useReasoning
        ? { reasoning_effort: 'high' }
        : { chat_template_kwargs: { enable_thinking: false } }),
    };
  }

  async chat(messages: ChatMessage[], options: InferenceOptions = {}): Promise<InferenceResponse> {
    if (!this.enabled || !this.binding) {
      throw new ProviderError({
        providerId: 'workers_ai',
        category: 'model_unavailable',
        message: 'Cloudflare Workers AI binding is disabled or unconfigured.',
        retryable: true,
      });
    }
    if (options.model && options.model !== this.model) {
      throw new ProviderError({
        providerId: 'workers_ai',
        category: 'model_unavailable',
        message: 'Requested Workers AI model is not in the approved free-tier allowlist.',
        retryable: true,
      });
    }

    const startTime = Date.now();
    const timeoutMs = options.timeoutMs || this.timeoutMs;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      const abortPromise = new Promise<never>((_resolve, reject) => {
        if (options.signal?.aborted) {
          reject(new Error('aborted'));
          return;
        }
        options.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
        timer = setTimeout(() => {
          timedOut = true;
          reject(new Error('timeout'));
        }, timeoutMs);
      });

      const raw = await Promise.race([
        this.binding.run(this.model, this.buildInput(messages, false, options)),
        abortPromise,
      ]);

      const parsed = parseWorkersAiJsonResponse(raw);
      if (!parsed.content) {
        throw new ProviderError({
          providerId: 'workers_ai',
          category: 'empty_response',
          message: 'Cloudflare Workers AI returned empty completion content.',
          retryable: true,
        });
      }

      return {
        content: parsed.content,
        role: 'assistant',
        finishReason: parsed.finishReason,
        providerId: 'workers_ai',
        modelId: this.model,
        usage: parsed.usage,
        durationMs: Date.now() - startTime,
      };
    } catch (err) {
      throw classifyWorkersAiError(err, timedOut, Boolean(options.signal?.aborted));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async *chatStream(messages: ChatMessage[], options: InferenceOptions = {}): AsyncIterable<StreamChunk> {
    if (!this.enabled || !this.binding) {
      throw new ProviderError({
        providerId: 'workers_ai',
        category: 'model_unavailable',
        message: 'Cloudflare Workers AI binding is disabled or unconfigured.',
        retryable: true,
      });
    }
    if (options.model && options.model !== this.model) {
      throw new ProviderError({
        providerId: 'workers_ai',
        category: 'model_unavailable',
        message: 'Requested Workers AI model is not in the approved free-tier allowlist.',
        retryable: true,
      });
    }

    const timeoutMs = options.timeoutMs || this.timeoutMs;
    let timedOut = false;
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    const inactivityMs = Math.min(timeoutMs, 15000);

    const awaitWithTimeout = <T>(promise: Promise<T>, waitMs: number): Promise<T> => {
      if (options.signal?.aborted) {
        return Promise.reject(new Error('aborted'));
      }
      return new Promise<T>((resolve, reject) => {
        const onAbort = () => {
          reader?.cancel().catch(() => {});
          cleanup();
          reject(new Error('aborted'));
        };
        const timer = setTimeout(() => {
          timedOut = true;
          reader?.cancel().catch(() => {});
          cleanup();
          reject(new Error('timeout'));
        }, waitMs);
        const cleanup = () => {
          clearTimeout(timer);
          options.signal?.removeEventListener('abort', onAbort);
        };
        options.signal?.addEventListener('abort', onAbort, { once: true });
        promise.then(
          (val) => {
            cleanup();
            resolve(val);
          },
          (err) => {
            cleanup();
            reject(err);
          }
        );
      });
    };

    try {
      const raw = await awaitWithTimeout(
        this.binding.run(this.model, this.buildInput(messages, true, options)),
        timeoutMs
      );

      // Fallback cleanly if binding or mock returned a non-stream response object
      if (!(raw instanceof ReadableStream)) {
        const parsed = parseWorkersAiJsonResponse(raw);
        if (!parsed.content) {
          throw new ProviderError({
            providerId: 'workers_ai',
            category: 'empty_response',
            message: 'Cloudflare Workers AI returned empty response.',
            retryable: true,
          });
        }
        yield {
          content: parsed.content,
          done: false,
          providerId: 'workers_ai',
          modelId: this.model,
        };
        yield {
          content: '',
          done: true,
          finishReason: parsed.finishReason,
          providerId: 'workers_ai',
          modelId: this.model,
          usage: parsed.usage,
        };
        return;
      }

      reader = raw.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let seenContent = false;
      let latestUsage: InferenceUsage | undefined;
      let lastFinishReason: 'stop' | 'length' | 'error' = 'stop';

      while (true) {
        if (options.signal?.aborted) {
          throw new ProviderError({
            providerId: 'workers_ai',
            category: 'aborted',
            message: 'Request cancelled by caller.',
            retryable: false,
          });
        }
        const { done, value } = await awaitWithTimeout(
          reader.read(),
          seenContent ? inactivityMs : timeoutMs
        );
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
        }
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        if (done && buffer) lines.push(buffer);

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr) continue;
          if (payloadStr === '[DONE]') {
            if (!seenContent) {
              throw new ProviderError({
                providerId: 'workers_ai',
                category: 'empty_response',
                message: 'Cloudflare Workers AI stream ended with zero visible tokens.',
                retryable: true,
              });
            }
            yield {
              content: '',
              done: true,
              finishReason: lastFinishReason,
              providerId: 'workers_ai',
              modelId: this.model,
              usage: latestUsage,
            };
            return;
          }

          let parsedPayload: any;
          try {
            parsedPayload = JSON.parse(payloadStr);
          } catch {
            continue;
          }
          const delta = extractStreamDelta(parsedPayload);
          if (delta.usage) latestUsage = delta.usage;
          if (delta.finishReason === 'length' || delta.finishReason === 'error' || delta.finishReason === 'stop') {
            lastFinishReason = delta.finishReason;
          }
          if (delta.content) {
            seenContent = true;
            yield {
              content: delta.content,
              done: false,
              providerId: 'workers_ai',
              modelId: this.model,
            };
          }
          if (delta.done && seenContent && latestUsage) {
            yield {
              content: '',
              done: true,
              finishReason: lastFinishReason,
              providerId: 'workers_ai',
              modelId: this.model,
              usage: latestUsage,
            };
            return;
          }
        }
        if (done) break;
      }

      if (!seenContent) {
        throw new ProviderError({
          providerId: 'workers_ai',
          category: 'empty_response',
          message: 'Cloudflare Workers AI stream produced no content.',
          retryable: true,
        });
      }
      yield {
        content: '',
        done: true,
        finishReason: lastFinishReason,
        providerId: 'workers_ai',
        modelId: this.model,
        usage: latestUsage,
      };
    } catch (err) {
      throw classifyWorkersAiError(err, timedOut, Boolean(options.signal?.aborted));
    } finally {
      await reader?.cancel().catch(() => {});
      reader?.releaseLock();
    }
  }
}
