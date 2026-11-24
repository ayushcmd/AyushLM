export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaChatOptions {
  model?: string;
  baseUrl?: string;
  temperature?: number;
  top_p?: number;
  stream?: boolean;
}

export interface OllamaChatResponse {
  message: {
    role: string;
    content: string;
  };
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

export class OllamaClient {
  private baseUrl: string;
  private defaultModel: string;

  constructor(options?: { baseUrl?: string; defaultModel?: string }) {
    this.baseUrl = options?.baseUrl || 'http://127.0.0.1:11434';
    this.defaultModel = options?.defaultModel || 'ayushlm-v1';
  }

  async chat(messages: ChatMessage[], options?: OllamaChatOptions): Promise<OllamaChatResponse> {
    const url = `${this.baseUrl}/api/chat`;
    const model = options?.model || this.defaultModel;

    const payload = {
      model,
      messages,
      stream: false,
      options: {
        temperature: options?.temperature !== undefined ? options?.temperature : 0.2,
        top_p: options?.top_p !== undefined ? options?.top_p : 0.9,
        think: false, // Suppress thinking tokens for fast, deterministic answers
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Ollama chat failed with status ${res.status}: ${errText}`);
    }

    const data = await res.json() as OllamaChatResponse;
    return data;
  }
}
