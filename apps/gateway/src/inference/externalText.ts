import type { AdditionalProviderConfig } from '../config/inferenceConfig.js';
import type { ProviderMetadata } from './capabilities.js';
import { ProviderError, type ChatMessage, type InferenceOptions, type InferenceProvider, type InferenceResponse, type StreamChunk } from './provider.js';

/** Both services implement the OpenAI text protocol. Destinations and models are server-owned. */
export class ExternalTextProvider implements InferenceProvider {
  readonly capabilities: import('./capabilities.js').ProviderCapability[] = ['text_generation'];
  constructor(readonly name: 'gemini' | 'openrouter', private config: AdditionalProviderConfig) {}

  getMetadata(): ProviderMetadata {
    return {
      providerId: this.name, displayName: this.name === 'gemini' ? 'Google Gemini' : 'OpenRouter',
      modelIds: [this.config.model], defaultModel: this.config.model,
      capabilities: ['text_generation'], implementedCapabilities: ['text_generation'],
      enabled: this.config.enabled && this.config.eligible, executionMode: 'remote',
      streamingSupported: true, privacyClassification: 'external_restricted',
      contextLimitTokens: this.name === 'gemini' ? 1048576 : 1000000,
      maxOutputTokens: 4096, timeoutMs: 25000,
      healthStatus: !this.config.configured ? 'unconfigured' : this.config.enabled ? 'healthy' : 'disabled',
      rateLimits: this.config.limits,
      costPolicy: { tier: 'external_free_tier', paidUsageEnabled: false, budgetSafetyMarginPct: 10 },
      publicKnowledgeApproved: Boolean(this.config.allowPublicKnowledge),
    };
  }

  async isAvailable(): Promise<boolean> { return this.getMetadata().enabled; }

  private error(category: ConstructorParameters<typeof ProviderError>[0]['category'], status?: number, retryAfter?: number) {
    return new ProviderError({
      providerId: this.name, category, statusCode: status,
      message: 'External text service ' + category + '.',
      retryable: !['auth_error', 'invalid_request', 'aborted'].includes(category),
      retryAfterSeconds: retryAfter,
    });
  }

  private async *generate(messages: ChatMessage[], options: InferenceOptions, stream: boolean): AsyncIterable<StreamChunk> {
    if (!this.config.enabled || !this.config.eligible || !this.config.apiKey ||
        (options.model && options.model !== this.config.model)) throw this.error('model_unavailable');
    const controller = new AbortController();
    let timedOut = false;
    const abort = () => controller.abort();
    if (options.signal?.aborted) controller.abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    const initialTimeoutMs = options.timeoutMs || 20000;
    const inactivityMs = Math.min(initialTimeoutMs, 15000);
    let timer = setTimeout(() => { timedOut = true; controller.abort(); }, initialTimeoutMs);
    const resetInactivityTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { timedOut = true; controller.abort(); }, inactivityMs);
    };
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const endpoint = this.name === 'gemini'
        ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
      const body: Record<string, unknown> = {
        model: this.config.model, messages, stream,
        max_tokens: Math.min(options.maxTokens || 1400, 4096),
        temperature: options.temperature ?? .4,
      };
      if (this.name === 'gemini') {
        const effort = options.reasoningEffort;
        // Gemini 3.8 Flash supports low, medium, high (minimal returns an error)
        body.reasoning_effort = effort === 'high' || effort === 'medium' || effort === 'low' ? effort : 'low';
      }
      if (stream) body.stream_options = { include_usage: true };
      if (this.name === 'openrouter') {
        body.provider = { only: this.config.allowedProviders, allow_fallbacks: false,
          data_collection: 'deny', max_price: { prompt: 0, completion: 0 } };
        body.reasoning = { exclude: true };
      }
      const response = await fetch(endpoint, {
        method: 'POST', headers: { Authorization: 'Bearer ' + this.config.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: controller.signal, redirect: 'error',
      });
      if (!response.ok) {
        const status = response.status;
        throw this.error(status === 401 || status === 403 ? 'auth_error' : status === 429 ? 'rate_limit' :
          status === 404 ? 'model_unavailable' : status >= 500 ? 'server_error' : 'invalid_request',
          status, Number(response.headers.get('retry-after')) || undefined);
      }
      const normalize = (data: any, streaming: boolean): StreamChunk => {
        if (data.error) throw this.error('server_error');
        const returnedModel = typeof data.model === 'string' ? data.model.replace(/^models\//, '') : '';
        if (returnedModel && returnedModel !== this.config.model) throw this.error('model_unavailable');
        const choice = data.choices?.[0];
        const content = streaming ? choice?.delta?.content : choice?.message?.content;
        if (content !== undefined && content !== null && typeof content !== 'string') throw this.error('empty_response');
        const reasoningTokens = data.usage?.completion_tokens_details?.reasoning_tokens ?? data.usage?.reasoning_tokens;
        return {
          content: content || '', done: Boolean(choice?.finish_reason),
          finishReason: choice?.finish_reason || undefined, providerId: this.name, modelId: this.config.model,
          usage: data.usage ? { promptTokens: data.usage.prompt_tokens || 0, completionTokens: data.usage.completion_tokens || 0,
            reasoningTokens: typeof reasoningTokens === 'number' ? reasoningTokens : undefined,
            totalTokens: data.usage.total_tokens || 0 } : undefined,
        };
      };
      if (!stream) { yield normalize(await response.json(), false); return; }
      if (!response.body) throw this.error('empty_response');
      reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finished = false;
      let seenContent = false;
      while (true) {
        const { done, value } = await reader.read();
        if (value) resetInactivityTimer();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        if (done && buffer) lines.push(buffer);
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') {
            if (!seenContent) throw this.error('empty_response');
            return;
          }
          if (!payload) continue;
          const chunk = normalize(JSON.parse(payload), true);
          seenContent ||= Boolean(chunk.content);
          finished ||= chunk.done;
          yield chunk;
        }
        if (done) break;
      }
      if (!seenContent || !finished) throw this.error('empty_response');
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw this.error(options.signal?.aborted ? 'aborted' : timedOut ? 'timeout' : 'network_error');
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      await reader?.cancel().catch(() => {});
      reader?.releaseLock();
      controller.abort();
    }
  }

  async chat(messages: ChatMessage[], options: InferenceOptions = {}): Promise<InferenceResponse> {
    for await (const result of this.generate(messages, options, false)) {
      if (!result.content.trim()) throw this.error('empty_response');
      return { ...result, role: 'assistant', finishReason: result.finishReason === 'length' ? 'length' : 'stop' };
    }
    throw this.error('empty_response');
  }

  chatStream(messages: ChatMessage[], options: InferenceOptions = {}): AsyncIterable<StreamChunk> {
    return this.generate(messages, options, true);
  }
}
