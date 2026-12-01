import {
  ProviderError,
  type ChatMessage,
  type InferenceOptions,
  type InferenceProvider,
  type InferenceResponse,
  type RateLimitSnapshot,
  type StreamChunk,
} from './provider.js';
import type { ProviderMetadata } from './capabilities.js';

const DEFAULT_GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODELS_ENDPOINT = 'https://api.groq.com/openai/v1/models';

export interface GroqProviderConfig {
  apiKey?: string;
  endpointUrl?: string;
  modelsUrl?: string;
  defaultModel?: string;
  advancedModel?: string;
  enabled?: boolean;
  timeoutMs?: number;
  rateLimits?: {
    rpm: number;
    rpd: number;
    tpm: number;
    tpd: number;
  };
}

function parseIntHeader(headers: Headers, key: string): number | undefined {
  const raw = headers.get(key);
  if (!raw) return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : undefined;
}

export function extractGroqRateLimitHeaders(headers: Headers): RateLimitSnapshot | undefined {
  const limitRequests = parseIntHeader(headers, 'x-ratelimit-limit-requests');
  const remainingRequests = parseIntHeader(headers, 'x-ratelimit-remaining-requests');
  const limitTokens = parseIntHeader(headers, 'x-ratelimit-limit-tokens');
  const remainingTokens = parseIntHeader(headers, 'x-ratelimit-remaining-tokens');
  const retryAfterSeconds = parseIntHeader(headers, 'retry-after');
  const resetRequests = headers.get('x-ratelimit-reset-requests') || undefined;
  const resetTokens = headers.get('x-ratelimit-reset-tokens') || undefined;

  if (
    limitRequests === undefined &&
    remainingRequests === undefined &&
    limitTokens === undefined &&
    remainingTokens === undefined &&
    retryAfterSeconds === undefined &&
    !resetRequests &&
    !resetTokens
  ) {
    return undefined;
  }

  return {
    limitRequests,
    remainingRequests,
    limitTokens,
    remainingTokens,
    resetRequests,
    resetTokens,
    retryAfterSeconds,
  };
}

function isGptOssReasoningModel(modelId: string): boolean {
  return modelId.includes('gpt-oss');
}

function composeSignal(callerSignal?: AbortSignal, timeoutMs = 20000): {
  signal: AbortSignal;
  wasTimedOut: () => boolean;
  cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onCallerAbort = () => {
    controller.abort();
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    },
  };
}

/**
 * Translates AyushLM InferenceOptions strictly into Groq's OpenAI-compatible payload,
 * stripping Ollama-only options (top_k, repeat_penalty, num_ctx, num_predict, think)
 * and applying valid mutually exclusive reasoning settings for OpenAI GPT-OSS models.
 */
export function buildGroqRequestPayload(
  messages: ChatMessage[],
  model: string,
  stream: boolean,
  options?: InferenceOptions
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    model,
    messages,
    stream,
    temperature: options?.temperature !== undefined ? Math.min(Math.max(options.temperature, 0), 2) : 0.4,
    top_p: options?.top_p !== undefined ? Math.min(Math.max(options.top_p, 0), 1) : 0.95,
    max_completion_tokens: options?.maxTokens ? Math.min(options.maxTokens, 4096) : 1024,
  };

  if (stream) {
    payload.stream_options = { include_usage: true };
  }

  if (isGptOssReasoningModel(model)) {
    payload.reasoning_effort = options?.reasoningEffort || 'low';
    // Official Groq docs: reasoning_format and include_reasoning are mutually exclusive
    if (options?.includeReasoning !== undefined) {
      payload.include_reasoning = options.includeReasoning;
    } else {
      payload.reasoning_format = options?.reasoningFormat || 'hidden';
    }
  }

  return payload;
}

/**
 * Hosted Groq inference adapter built cleanly on Web Standard Fetch & Streams APIs
 * for 100% Cloudflare Workers compatibility without Node-only SDK overhead.
 */
export class GroqInferenceProvider implements InferenceProvider {
  readonly name = 'groq';
  readonly capabilities = ['text_generation' as const];
  private apiKey?: string;
  private endpointUrl: string;
  private modelsUrl: string;
  private defaultModel: string;
  private advancedModel: string;
  private enabled: boolean;
  private timeoutMs: number;
  private rateLimits: { rpm: number; rpd: number; tpm: number; tpd: number };

  constructor(config: GroqProviderConfig = {}) {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.endpointUrl = config.endpointUrl || DEFAULT_GROQ_ENDPOINT;
    this.modelsUrl = config.modelsUrl || DEFAULT_GROQ_MODELS_ENDPOINT;
    this.defaultModel = config.defaultModel || 'openai/gpt-oss-120b';
    this.advancedModel = config.advancedModel || 'openai/gpt-oss-120b';
    this.enabled = config.enabled ?? Boolean(this.apiKey);
    this.timeoutMs = config.timeoutMs || 22000;
    this.rateLimits = config.rateLimits || { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 };
  }

  getMetadata(): ProviderMetadata {
    const modelIds = Array.from(new Set([this.defaultModel, this.advancedModel]));
    return {
      providerId: 'groq',
      displayName: 'Groq Cloud (GPT-OSS)',
      modelIds,
      defaultModel: this.defaultModel,
      capabilities: ['text_generation'],
      implementedCapabilities: ['text_generation'],
      enabled: this.enabled && Boolean(this.apiKey),
      executionMode: 'remote',
      streamingSupported: true,
      privacyClassification: 'external_restricted',
      contextLimitTokens: 131072,
      maxOutputTokens: 4096,
      timeoutMs: this.timeoutMs,
      healthStatus: !this.apiKey ? 'unconfigured' : this.enabled ? 'healthy' : 'disabled',
      rateLimits: this.rateLimits,
      costPolicy: {
        tier: 'external_free_tier',
        paidUsageEnabled: false,
        budgetSafetyMarginPct: 10,
      },
    };
  }

  async isAvailable(): Promise<boolean> {
    if (!this.enabled || !this.apiKey) return false;
    const { signal, cleanup } = composeSignal(undefined, 4000);
    try {
      const res = await fetch(this.modelsUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal,
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      cleanup();
    }
  }

  private classifyHttpError(status: number, bodyText: string, headers: Headers): ProviderError {
    const rateLimitSnapshot = extractGroqRateLimitHeaders(headers);
    const parsedMsg = `Groq service error (${status}).`;

    if (status === 401 || status === 403) {
      return new ProviderError({
        providerId: 'groq',
        category: 'auth_error',
        message: 'Groq authentication failed. Verify GROQ_API_KEY configuration.',
        statusCode: status,
        retryable: false,
        rateLimitSnapshot,
      });
    }

    if (status === 429) {
      return new ProviderError({
        providerId: 'groq',
        category: 'rate_limit',
        message: `Groq rate limit exceeded: ${parsedMsg}`,
        statusCode: 429,
        retryable: true,
        retryAfterSeconds: rateLimitSnapshot?.retryAfterSeconds,
        rateLimitSnapshot,
      });
    }

    if (status === 404 || (status === 400 && /model/i.test(bodyText))) {
      return new ProviderError({
        providerId: 'groq',
        category: 'model_unavailable',
        message: `Groq model unavailable: ${parsedMsg}`,
        statusCode: status,
        retryable: true,
        rateLimitSnapshot,
      });
    }

    if (status >= 500) {
      return new ProviderError({
        providerId: 'groq',
        category: 'server_error',
        message: `Groq upstream error (${status}): ${parsedMsg}`,
        statusCode: status,
        retryable: true,
        rateLimitSnapshot,
      });
    }

    return new ProviderError({
      providerId: 'groq',
      category: 'invalid_request',
      message: `Groq rejected request (${status}): ${parsedMsg}`,
      statusCode: status,
      retryable: false,
      rateLimitSnapshot,
    });
  }

  private resolveTargetModel(requestedModel?: string): string {
    // Public identifier 'ayushlm-v1' maps internally to configured Groq model
    if (!requestedModel || requestedModel === 'ayushlm-v1') {
      return this.defaultModel;
    }
    return requestedModel;
  }

  async chat(messages: ChatMessage[], options?: InferenceOptions): Promise<InferenceResponse> {
    if (!this.enabled || !this.apiKey) {
      throw new ProviderError({
        providerId: 'groq',
        category: 'auth_error',
        message: 'Groq provider is disabled or unconfigured.',
        retryable: true,
      });
    }

    const model = this.resolveTargetModel(options?.model);
    const payload = buildGroqRequestPayload(messages, model, false, options);
    const startTime = Date.now();
    const { signal, wasTimedOut, cleanup } = composeSignal(options?.signal, options?.timeoutMs || this.timeoutMs);

    try {
      const res = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });

      const rlSnapshot = extractGroqRateLimitHeaders(res.headers);
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw this.classifyHttpError(res.status, errBody, res.headers);
      }

      const data: any = await res.json();
      let content = data?.choices?.[0]?.message?.content || '';
      content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

      if (!content) {
        throw new ProviderError({
          providerId: 'groq',
          category: 'empty_response',
          message: 'Groq returned an empty completion content.',
          retryable: true,
          rateLimitSnapshot: rlSnapshot,
        });
      }

      const rawFinish = data?.choices?.[0]?.finish_reason;
      const finishReason: 'stop' | 'length' | 'error' = rawFinish === 'length' ? 'length' : 'stop';

      return {
        content,
        role: data?.choices?.[0]?.message?.role || 'assistant',
        finishReason,
        providerId: 'groq',
        modelId: data?.model || model,
        usage: {
          promptTokens: data?.usage?.prompt_tokens || 0,
          completionTokens: data?.usage?.completion_tokens || 0,
          reasoningTokens:
            data?.usage?.completion_tokens_details?.reasoning_tokens ?? data?.usage?.reasoning_tokens,
          totalTokens: data?.usage?.total_tokens || 0,
        },
        durationMs: Date.now() - startTime,
        rateLimitSnapshot: rlSnapshot,
      };
    } catch (err: any) {
      if (err instanceof ProviderError) throw err;
      if (err?.name === 'AbortError') {
        if (options?.signal?.aborted && !wasTimedOut()) {
          throw new ProviderError({
            providerId: 'groq',
            category: 'aborted',
            message: 'Request cancelled by caller.',
            retryable: false,
          });
        }
        throw new ProviderError({
          providerId: 'groq',
          category: 'timeout',
          message: `Groq request timed out after ${options?.timeoutMs || this.timeoutMs}ms.`,
          retryable: true,
        });
      }
      throw new ProviderError({
        providerId: 'groq',
        category: 'network_error',
        message: `Groq network error: ${err?.message || 'Unknown failure'}`,
        retryable: true,
      });
    } finally {
      cleanup();
    }
  }

  async *chatStream(messages: ChatMessage[], options?: InferenceOptions): AsyncIterable<StreamChunk> {
    if (!this.enabled || !this.apiKey) {
      throw new ProviderError({
        providerId: 'groq',
        category: 'auth_error',
        message: 'Groq provider is disabled or unconfigured.',
        retryable: true,
      });
    }

    const model = this.resolveTargetModel(options?.model);
    const payload = buildGroqRequestPayload(messages, model, true, options);
    const initialTimeoutMs = options?.timeoutMs || this.timeoutMs;
    const inactivityTimeoutMs = Math.max(initialTimeoutMs, 15000);
    const controller = new AbortController();
    let timedOut = false;
    let timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, initialTimeoutMs);
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const resetStreamTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, inactivityTimeoutMs);
    };
    const cleanup = () => {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
    };
    const wasTimedOut = () => timedOut;
    const signal = controller.signal;

    let res: Response;
    try {
      res = await fetch(this.endpointUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err: any) {
      cleanup();
      if (err?.name === 'AbortError') {
        throw new ProviderError({
          providerId: 'groq',
          category: options?.signal?.aborted && !wasTimedOut() ? 'aborted' : 'timeout',
          message: options?.signal?.aborted && !wasTimedOut() ? 'Request cancelled by caller.' : 'Groq stream connection timed out.',
          retryable: !(options?.signal?.aborted && !wasTimedOut()),
        });
      }
      throw new ProviderError({
        providerId: 'groq',
        category: 'network_error',
        message: `Groq network failure: ${err?.message || 'Connection error'}`,
        retryable: true,
      });
    }

    const rlSnapshot = extractGroqRateLimitHeaders(res.headers);
    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => '');
      cleanup();
      throw this.classifyHttpError(res.status, errBody, res.headers);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let resolvedModel = model;

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) resetStreamTimer();

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();

          if (dataStr === '[DONE]') {
            yield {
              content: '',
              done: true,
              finishReason: 'stop',
              providerId: 'groq',
              modelId: resolvedModel,
              rateLimitSnapshot: rlSnapshot,
            };
            return;
          }

          try {
            const parsed = JSON.parse(dataStr);
            if (parsed?.model) resolvedModel = parsed.model;

            if (parsed?.error?.message) {
              throw new ProviderError({
                providerId: 'groq',
                category: 'server_error',
                message: parsed.error.message,
                retryable: true,
              });
            }

            const choice = parsed?.choices?.[0];
            // Never surface internal reasoning fields (`delta.reasoning`) in assistant stream text
            const deltaText = typeof choice?.delta?.content === 'string' ? choice.delta.content : '';
            const finishReason = choice?.finish_reason || undefined;
            const rawUsage = parsed?.usage || parsed?.x_groq?.usage;

            const rawReasoning = rawUsage?.completion_tokens_details?.reasoning_tokens ?? rawUsage?.reasoning_tokens;
            const usage = rawUsage
              ? {
                  promptTokens: rawUsage.prompt_tokens || 0,
                  completionTokens: rawUsage.completion_tokens || 0,
                  reasoningTokens: typeof rawReasoning === 'number' ? rawReasoning : undefined,
                  totalTokens: rawUsage.total_tokens || 0,
                }
              : undefined;

            if (deltaText || finishReason || usage) {
              yield {
                content: deltaText,
                done: Boolean(finishReason),
                finishReason,
                providerId: 'groq',
                modelId: resolvedModel,
                usage,
                rateLimitSnapshot: rlSnapshot,
              };
            }
          } catch (innerErr) {
            if (innerErr instanceof ProviderError) throw innerErr;
          }
        }
      }
    } catch (streamErr: any) {
      if (streamErr instanceof ProviderError) throw streamErr;
      if (streamErr?.name === 'AbortError') {
        throw new ProviderError({
          providerId: 'groq',
          category: options?.signal?.aborted && !wasTimedOut() ? 'aborted' : 'timeout',
          message: options?.signal?.aborted && !wasTimedOut() ? 'Stream cancelled by caller.' : 'Groq stream timed out.',
          retryable: !(options?.signal?.aborted && !wasTimedOut()),
        });
      }
      throw new ProviderError({
        providerId: 'groq',
        category: 'network_error',
        message: `Groq stream interrupted: ${streamErr?.message || 'Read failure'}`,
        retryable: true,
      });
    } finally {
      cleanup();
      reader.releaseLock();
    }
  }
}
