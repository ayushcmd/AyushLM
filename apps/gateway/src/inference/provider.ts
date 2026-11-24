export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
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
  signal?: AbortSignal;
}

export interface InferenceResponse {
  content: string;
  role: string;
  finishReason: 'stop' | 'length' | 'error';
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  durationMs?: number;
}

export interface StreamChunk {
  content: string;
  done: boolean;
  finishReason?: string;
}

export interface InferenceProvider {
  name: string;
  isAvailable(): Promise<boolean>;
  chat(messages: ChatMessage[], options?: InferenceOptions): Promise<InferenceResponse>;
  chatStream(messages: ChatMessage[], options?: InferenceOptions): AsyncIterable<StreamChunk>;
}
