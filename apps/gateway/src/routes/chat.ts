import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { OllamaProvider } from '../inference/ollama.js';
import { requireOwner } from '../middleware/scopes.js';
import { planHybridResponse } from '../intelligence/router.js';
import {
  validateAndSanitizeResponse,
  StreamingResponseSanitizer,
} from '../intelligence/guardrails.js';
import { ABSTENTION_BY_LANGUAGE } from '../retrieval/context.js';
import type { Env } from '../index.js';
import type { Visibility } from '../types/knowledge.js';
import type { ChatMessage } from '../inference/provider.js';

export const chatRouter = new Hono<{ Bindings: Env }>();

const ChatCompletionRequestSchema = z.object({
  model: z.string().default('ayushlm-v1'),
  messages: z
    .array(
      z.object({
        role: z.enum(['system', 'user', 'assistant']),
        content: z.string().min(1),
      })
    )
    .min(1)
    .max(50),
  stream: z.boolean().default(false),
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.number().int().positive().max(2048).optional(),
});

function createDbAdapter(db: D1Database) {
  return {
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const stmt = db.prepare(sql);
      const res = await (params.length > 0 ? stmt.bind(...params).all<T>() : stmt.all<T>());
      return res.results || [];
    },
  };
}

function normalizeLegacyChatMessages(body: any): ChatMessage[] {
  if (Array.isArray(body?.messages) && body.messages.length > 0) {
    return body.messages
      .filter((m: any) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .map((m: any) => ({
        role: m.role === 'assistant' || m.role === 'system' ? m.role : 'user',
        content: m.content.trim(),
      }));
  }
  const single = body?.message || body?.query || body?.prompt || '';
  if (typeof single === 'string' && single.trim()) {
    return [{ role: 'user', content: single.trim() }];
  }
  return [];
}

// 1. GET /v1/models (OpenAI Compatible)
chatRouter.get('/models', (c) => {
  return c.json({
    object: 'list',
    data: [
      {
        id: 'ayushlm-v1',
        object: 'model',
        created: 1732454400,
        owned_by: 'ayushcmd',
        permission: [],
        root: 'qwen3:0.6b',
        parent: null,
      },
    ],
  });
});

// 2. POST /v1/chat/completions (OpenAI Compatible — Hybrid Engine + Streaming)
chatRouter.post('/chat/completions', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parseResult = ChatCompletionRequestSchema.safeParse(body);

  if (!parseResult.success) {
    return c.json(
      {
        error: {
          message: 'Invalid request schema.',
          type: 'invalid_request_error',
          param: parseResult.error.errors[0]?.path.join('.'),
          code: 'invalid_value',
        },
      },
      400
    );
  }

  const { model, messages, stream, temperature, max_tokens } = parseResult.data;

  if (model !== 'ayushlm-v1') {
    return c.json(
      {
        error: {
          message: `The model '${model}' does not exist or is not supported. Supported models: ['ayushlm-v1'].`,
          type: 'invalid_request_error',
          param: 'model',
          code: 'model_not_found',
        },
      },
      400
    );
  }

  const auth = c.get('authContext');
  const isOwnerMode = auth.type === 'owner' || auth.scopes.includes('private:read');
  const allowedVisibility: Visibility[] = isOwnerMode ? ['public', 'private'] : ['public'];

  const dbAdapter = createDbAdapter(c.env.DB);
  const plan = await planHybridResponse({
    messages,
    allowedVisibility,
    db: dbAdapter,
    isOwnerMode,
    temperature,
    maxTokens: max_tokens,
  });

  const completionId = `chatcmpl-${randomUUID()}`;
  const createdTimestamp = Math.floor(Date.now() / 1000);

  // Deterministic Routes: A (Assistant Identity), B (Direct D1 Fact), D (Abstention), E (Clarification)
  if (plan.deterministicText !== undefined) {
    const detText = plan.deterministicText;
    if (stream) {
      return streamSSE(c, async (sseStream) => {
        const firstChunk: Record<string, any> = {
          id: completionId,
          object: 'chat.completion.chunk',
          created: createdTimestamp,
          model: 'ayushlm-v1',
          choices: [
            {
              index: 0,
              delta: { role: 'assistant', content: detText },
              finish_reason: null,
            },
          ],
        };
        if (plan.citations.length > 0) {
          firstChunk.citations = plan.citations;
        }
        await sseStream.writeSSE({ data: JSON.stringify(firstChunk) });
        await sseStream.writeSSE({
          data: JSON.stringify({
            id: completionId,
            object: 'chat.completion.chunk',
            created: createdTimestamp,
            model: 'ayushlm-v1',
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          }),
        });
        await sseStream.writeSSE({ data: '[DONE]' });
      });
    }

    return c.json({
      id: completionId,
      object: 'chat.completion',
      created: createdTimestamp,
      model: 'ayushlm-v1',
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: detText,
          },
          finish_reason: 'stop',
        },
      ],
      usage: {
        prompt_tokens: Math.round(plan.userQuery.length / 4),
        completion_tokens: Math.round(detText.length / 4),
        total_tokens: Math.round((plan.userQuery.length + detText.length) / 4),
      },
      ayushlm_metadata: {
        route: plan.route,
        intent: plan.planMeta.intent,
        abstained: plan.abstained,
        reason: plan.abstentionReason || plan.planMeta.rewriteReason,
        sources: plan.citations,
      },
    });
  }

  // Generative Routes: C (Grounded RAG) or F (General LLM)
  const provider = new OllamaProvider({
    baseUrl: c.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    defaultModel: 'ayushlm-v1',
  });

  const inferenceMessages = plan.inferenceMessages || messages;
  const inferenceOpts = plan.inferenceOptions || {};

  if (stream) {
    return streamSSE(c, async (sseStream) => {
      const sanitizer = new StreamingResponseSanitizer({
        userQuery: plan.userQuery,
        language: plan.language,
        isGeneralQuery: plan.isGeneralQuery,
      });

      try {
        const streamChunks = provider.chatStream(inferenceMessages, {
          ...inferenceOpts,
          signal: c.req.raw?.signal,
        });

        let isFirst = true;
        let finalFinishReason = 'stop';

        for await (const chunk of streamChunks) {
          if (chunk.done && chunk.finishReason) {
            finalFinishReason = chunk.finishReason;
          }
          const safeDelta = sanitizer.pushChunk(chunk.content);
          if (safeDelta) {
            const delta: Record<string, string> = {};
            if (isFirst) delta.role = 'assistant';
            delta.content = safeDelta;

            const chunkData: Record<string, any> = {
              id: completionId,
              object: 'chat.completion.chunk',
              created: createdTimestamp,
              model: 'ayushlm-v1',
              choices: [{ index: 0, delta, finish_reason: null }],
            };
            if (isFirst && plan.citations.length > 0) {
              chunkData.citations = plan.citations;
            }
            isFirst = false;

            await sseStream.writeSSE({ data: JSON.stringify(chunkData) });
          }
        }

        // Flush remaining prefix/tail buffer safely
        const remainder = sanitizer.flush();
        if (remainder || isFirst) {
          const delta: Record<string, string> = {};
          if (isFirst) delta.role = 'assistant';
          if (remainder) delta.content = remainder;

          const tailChunk: Record<string, any> = {
            id: completionId,
            object: 'chat.completion.chunk',
            created: createdTimestamp,
            model: 'ayushlm-v1',
            choices: [{ index: 0, delta, finish_reason: null }],
          };
          if (isFirst && plan.citations.length > 0) {
            tailChunk.citations = plan.citations;
          }
          isFirst = false;
          await sseStream.writeSSE({ data: JSON.stringify(tailChunk) });
        }

        await sseStream.writeSSE({
          data: JSON.stringify({
            id: completionId,
            object: 'chat.completion.chunk',
            created: createdTimestamp,
            model: 'ayushlm-v1',
            choices: [{ index: 0, delta: {}, finish_reason: finalFinishReason }],
          }),
        });
        await sseStream.writeSSE({ data: '[DONE]' });
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        await sseStream.writeSSE({
          data: JSON.stringify({
            error: {
              message: `Inference stream failed: ${err.message}`,
              type: 'server_error',
            },
          }),
        });
      }
    });
  }

  // Non-streaming completion with full response guardrails
  try {
    const response = await provider.chat(inferenceMessages, inferenceOpts);
    const validated = validateAndSanitizeResponse(response.content, {
      userQuery: plan.userQuery,
      language: plan.language,
      finishReason: response.finishReason,
      isGeneralQuery: plan.isGeneralQuery,
    });

    return c.json({
      id: completionId,
      object: 'chat.completion',
      created: createdTimestamp,
      model: 'ayushlm-v1',
      choices: [
        {
          index: 0,
          message: {
            role: 'assistant',
            content: validated.cleanText,
          },
          finish_reason: response.finishReason,
        },
      ],
      usage: {
        prompt_tokens: response.usage?.promptTokens || 0,
        completion_tokens: response.usage?.completionTokens || 0,
        total_tokens: response.usage?.totalTokens || 0,
      },
      ayushlm_metadata: {
        route: plan.route,
        intent: plan.planMeta.intent,
        abstained: false,
        sources: plan.citations,
        guardrails: validated.flags,
      },
    });
  } catch (err: any) {
    return c.json(
      {
        error: {
          message: `Inference provider error: ${err.message}`,
          type: 'service_unavailable',
          code: 'provider_error',
        },
      },
      503
    );
  }
});

// 3. POST /v1/public/chat (Simplified Public Endpoint sharing Unified Hybrid Engine)
chatRouter.post('/public/chat', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const messages = normalizeLegacyChatMessages(body);

  if (messages.length === 0) {
    return c.json({ error: 'Missing required field: "message"' }, 400);
  }

  const startTime = Date.now();
  const dbAdapter = createDbAdapter(c.env.DB);
  const plan = await planHybridResponse({
    messages,
    allowedVisibility: ['public'],
    db: dbAdapter,
    isOwnerMode: false,
  });

  if (plan.deterministicText !== undefined) {
    return c.json({
      answer: plan.deterministicText,
      abstained: plan.abstained,
      route: plan.route,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  }

  const provider = new OllamaProvider({
    baseUrl: c.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    defaultModel: 'ayushlm-v1',
  });

  try {
    const res = await provider.chat(plan.inferenceMessages || messages, plan.inferenceOptions);
    const validated = validateAndSanitizeResponse(res.content, {
      userQuery: plan.userQuery,
      language: plan.language,
      finishReason: res.finishReason,
      isGeneralQuery: plan.isGeneralQuery,
    });

    return c.json({
      answer: validated.cleanText,
      abstained: false,
      route: plan.route,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  } catch (err: any) {
    return c.json({
      answer: ABSTENTION_BY_LANGUAGE[plan.language] || ABSTENTION_BY_LANGUAGE.en,
      abstained: true,
      error: err.message,
      latency_ms: Date.now() - startTime,
    });
  }
});

// 4. POST /v1/owner/chat (Protected Owner-Only Chat sharing Unified Hybrid Engine)
chatRouter.post('/owner/chat', requireOwner(), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const messages = normalizeLegacyChatMessages(body);

  if (messages.length === 0) {
    return c.json({ error: 'Missing required field: "message"' }, 400);
  }

  const startTime = Date.now();
  const dbAdapter = createDbAdapter(c.env.DB);
  const plan = await planHybridResponse({
    messages,
    allowedVisibility: ['public', 'private'],
    db: dbAdapter,
    isOwnerMode: true,
  });

  if (plan.deterministicText !== undefined) {
    return c.json({
      answer: plan.deterministicText,
      abstained: plan.abstained,
      route: plan.route,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  }

  const provider = new OllamaProvider({
    baseUrl: c.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    defaultModel: 'ayushlm-v1',
  });

  try {
    const res = await provider.chat(plan.inferenceMessages || messages, plan.inferenceOptions);
    const validated = validateAndSanitizeResponse(res.content, {
      userQuery: plan.userQuery,
      language: plan.language,
      finishReason: res.finishReason,
      isGeneralQuery: plan.isGeneralQuery,
    });

    return c.json({
      answer: validated.cleanText,
      abstained: false,
      route: plan.route,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  } catch (err: any) {
    return c.json(
      {
        error: `Inference failed: ${err.message}`,
        latency_ms: Date.now() - startTime,
      },
      500
    );
  }
});
