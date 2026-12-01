import type { ProviderCapability, ProviderMetadata } from './capabilities.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface RateLimitSnapshot {
  limitRequests?: number;
  remainingRequests?: number;
  limitTokens?: number;
  remainingTokens?: number;
  resetRequests?: string;
  resetTokens?: string;
  retryAfterSeconds?: number;
}

export interface InferenceOptions {
  model?: string;
  temperature?: number;
  top_p?: number;
  top_k?: number;
  repeat_penalty?: number;
  maxTokens?: number;
  contextLength?: number;
  think?: boolean;
  reasoningEffort?: 'low' | 'medium' | 'high';
  reasoningFormat?: 'hidden' | 'parsed' | 'raw';
  includeReasoning?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface InferenceUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  reasoningTokens?: number;
}

export interface InferenceResponse {
  content: string;
  role: string;
  finishReason: 'stop' | 'length' | 'error';
  providerId?: string;
  modelId?: string;
  usage?: InferenceUsage;
  durationMs?: number;
  rateLimitSnapshot?: RateLimitSnapshot;
}

export interface StreamChunk {
  content: string;
  done: boolean;
  finishReason?: string;
  providerId?: string;
  modelId?: string;
  usage?: InferenceUsage;
  rateLimitSnapshot?: RateLimitSnapshot;
}

export type ProviderErrorCategory =
  | 'auth_error'
  | 'rate_limit'
  | 'timeout'
  | 'server_error'
  | 'network_error'
  | 'invalid_request'
  | 'empty_response'
  | 'model_unavailable'
  | 'aborted';

export class ProviderError extends Error {
  readonly providerId: string;
  readonly category: ProviderErrorCategory;
  readonly statusCode?: number;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;
  readonly rateLimitSnapshot?: RateLimitSnapshot;

  constructor(params: {
    providerId: string;
    category: ProviderErrorCategory;
    message: string;
    statusCode?: number;
    retryable: boolean;
    retryAfterSeconds?: number;
    rateLimitSnapshot?: RateLimitSnapshot;
  }) {
    super(params.message);
    this.name = 'ProviderError';
    this.providerId = params.providerId;
    this.category = params.category;
    this.statusCode = params.statusCode;
    this.retryable = params.retryable;
    this.retryAfterSeconds = params.retryAfterSeconds;
    this.rateLimitSnapshot = params.rateLimitSnapshot;
  }
}

export interface InferenceProvider {
  name: string;
  capabilities?: ProviderCapability[];
  getMetadata?(): ProviderMetadata;
  isAvailable(): Promise<boolean>;
  chat(messages: ChatMessage[], options?: InferenceOptions): Promise<InferenceResponse>;
  chatStream(messages: ChatMessage[], options?: InferenceOptions): AsyncIterable<StreamChunk>;
}
