import { getOrUpdateRegistry } from '../inference/runtime.js';
import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { executeUnified as executeWithFallback, streamUnified as streamWithFallback } from '../inference/orchestrator.js';
import { getInferenceSettings, recordInferenceTelemetry } from '../inference/usage.js';
import { resolveInferenceConfig, type ResolvedInferenceConfig } from '../config/inferenceConfig.js';
import { requireOwner } from '../middleware/scopes.js';
import { planHybridResponse } from '../intelligence/router.js';
import { formatHelpfulUncertainty } from '../intelligence/responsePolicy.js';
import {
  validateAndSanitizeResponse,
  StreamingResponseSanitizer,
} from '../intelligence/guardrails.js';
import type { DatabaseQuerier } from '../retrieval/engine.js';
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
  max_tokens: z.number().int().positive().max(4096).optional(),
});

function createDbAdapter(db: D1Database): DatabaseQuerier {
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

async function resolveInferenceRuntime(env: Env, dbAdapter: DatabaseQuerier) {
  const dbSettings = await getInferenceSettings(dbAdapter);
  const config = resolveInferenceConfig(env, dbSettings);
  const registry = getOrUpdateRegistry(config);
  return { config, registry };
}

// 1. GET /v1/models (OpenAI Compatible — Platform Router + Registered Capabilities)
chatRouter.get('/models', async (c) => {
  const dbAdapter = createDbAdapter(c.env.DB);
  const { config } = await resolveInferenceRuntime(c.env, dbAdapter);

  const hasMultiProvider =
    Boolean(config.additionalProviders?.gemini?.enabled) || Boolean(config.workersAi?.enabled);

  const models: Array<Record<string, any>> = [
    {
      id: 'ayushlm-v1',
      object: 'model',
      created: 1732454400,
      owned_by: 'ayushcmd',
      permission: [],
      root: config.ollamaEnabled ? config.ollamaModel : config.groqModel,
      parent: null,
      routing_mode: config.routingMode,
      active_provider: config.ollamaEnabled ? 'hybrid' : hasMultiProvider ? 'multi_provider' : 'groq',
    },
  ];

  if (config.additionalProviders?.gemini?.enabled && config.routingMode !== 'local_only' && config.routingMode !== 'groq_only') {
    models.push({
      id: config.additionalProviders.gemini.model,
      object: 'model',
      created: 1732454400,
      owned_by: 'google',
      permission: [],
      root: config.additionalProviders.gemini.model,
      parent: 'ayushlm-v1',
    });
  }

  if (config.groqConfigured && config.groqEnabled && config.routingMode !== 'local_only') {
    models.push({
      id: config.groqModel,
      object: 'model',
      created: 1732454400,
      owned_by: 'groq',
      permission: [],
      root: config.groqModel,
      parent: 'ayushlm-v1',
    });
    if (config.groqAdvancedModel && config.groqAdvancedModel !== config.groqModel) {
      models.push({
        id: config.groqAdvancedModel,
        object: 'model',
        created: 1732454400,
        owned_by: 'groq',
        permission: [],
        root: config.groqAdvancedModel,
        parent: 'ayushlm-v1',
      });
    }
  }

  if (config.workersAi?.enabled && config.routingMode !== 'local_only' && config.routingMode !== 'groq_only') {
    models.push({
      id: config.workersAi.model,
      object: 'model',
      created: 1732454400,
      owned_by: 'cloudflare',
      permission: [],
      root: config.workersAi.model,
      parent: 'ayushlm-v1',
    });
  }

  return c.json({
    object: 'list',
    data: models,
  });
});

// 2. POST /v1/chat/completions & POST /v1/public/chat/completions
async function handleChatCompletion(
  c: Context<{ Bindings: Env }>,
  options: { forcePublic?: boolean } = {}
) {
  const body = await c.req.json().catch(() => null);
  const parseResult = ChatCompletionRequestSchema.safeParse(body);

  if (!parseResult.success) {
    return c.json(
      {
        error: {
          message: 'Invalid request schema.',
          type: 'invalid_request_error',
          param: parseResult.error.issues[0]?.path.join('.'),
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

  const requestStartMs = Date.now();
  const auth = c.get('authContext');
  const isOwnerMode = options.forcePublic
    ? false
    : auth.type === 'owner' || auth.scopes.includes('private:read');
  const allowedVisibility: Visibility[] = isOwnerMode ? ['public', 'private'] : ['public'];

  const dbAdapter = createDbAdapter(c.env.DB);
  const { config, registry } = await resolveInferenceRuntime(c.env, dbAdapter);

  const plan = await planHybridResponse({
    messages,
    allowedVisibility,
    db: dbAdapter,
    isOwnerMode,
    temperature,
    maxTokens: max_tokens,
    env: c.env,
    config,
    registry,
  });

  const completionId = `chatcmpl-${randomUUID()}`;
  const createdTimestamp = Math.floor(Date.now() / 1000);

  // Deterministic Routes: A (Assistant Identity), B (Direct D1 Fact / Project Inventory), E (Uncertainty / Clarification)
  if (plan.deterministicText !== undefined) {
    const detText = plan.deterministicText;
    const providerId = plan.planMeta.provider || 'deterministic';
    const modelId = plan.planMeta.foundationModel || 'rule-engine';

    await recordInferenceTelemetry(dbAdapter, {
      providerId,
      foundationModel: modelId,
      route: plan.route,
      policyRoute: plan.policyRoute,
      routingReason: plan.routingReason,
      fallbackOccurred: false,
      deterministicBypass: true,
      latencyMs: Date.now() - requestStartMs,
      inputTokens: Math.round(plan.userQuery.length / 4),
      outputTokens: Math.round(detText.length / 4),
    });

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
          ayushlm_metadata: {
            route: plan.route,
            policy_route: plan.policyRoute,
            provider: providerId,
            foundation_model: modelId,
            routing_reason: plan.routingReason,
            fallback_occurred: false,
          },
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
        policy_route: plan.policyRoute,
        intent: plan.planMeta.intent,
        abstained: plan.abstained,
        reason: plan.abstentionReason || plan.planMeta.rewriteReason,
        routing_reason: plan.routingReason,
        provider: providerId,
        foundation_model: modelId,
        fallback_occurred: false,
        sources: plan.citations,
      },
    });
  }

  // Generative Multi-Provider Execution (Route C Local RAG / Route D External Groq RAG / Route F General)
  const inferenceMessages = plan.inferenceMessages || messages;
  const primary = plan.primaryTarget || {
    providerId: 'ollama' as const,
    modelId: config.ollamaModel,
    options: plan.inferenceOptions || {},
    routingReason: plan.routingReason || 'default_ollama',
  };
  const privacyContext = plan.externalPrivacyContext || {
    containsPrivateKnowledge: !plan.isGeneralQuery,
    containsApprovedPublicKnowledge: false,
    isOwnerConversation: isOwnerMode,
    hasPrivateOrPersonalHistory: !plan.isGeneralQuery,
    isGeneralConversation: plan.isGeneralQuery,
  };

  if (stream) {
    return streamSSE(c, async (sseStream) => {
      const controller = new AbortController();
      sseStream.onAbort(() => controller.abort());
      const signal = AbortSignal.any([controller.signal, c.req.raw.signal]);
      const sanitizer = new StreamingResponseSanitizer({
        userQuery: plan.userQuery,
        language: plan.language,
        isGeneralQuery: plan.isGeneralQuery,
      });

      let isFirst = true;
      let activeProvider: string = primary.providerId;
      let activeModel: string = primary.modelId;
      let fallbackOccurred = false;
      let fallbackReason: string | undefined;

      try {
        const events = streamWithFallback({
          registry,
          db: dbAdapter,
          config,
          primary,
          fallback: plan.fallbackTarget,
          messages: inferenceMessages,
          privacyMessages: messages,
          privacyContext,
          route: plan.route,
          policyRoute: plan.policyRoute,
          signal,
        });

        for await (const ev of events) {
          if (ev.providerId) activeProvider = ev.providerId;
          if (ev.modelId) activeModel = ev.modelId;
          if (ev.fallbackOccurred !== undefined) fallbackOccurred = ev.fallbackOccurred;
          if (ev.fallbackReason) fallbackReason = ev.fallbackReason;

          if (ev.type === 'token' && ev.token) {
            const safeDelta = sanitizer.pushChunk(ev.token);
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
              if (isFirst) {
                if (plan.citations.length > 0) chunkData.citations = plan.citations;
                chunkData.ayushlm_metadata = {
                  route: plan.route,
                  policy_route: plan.policyRoute,
                  provider: activeProvider,
                  foundation_model: activeModel,
                  routing_reason: plan.routingReason,
                  fallback_occurred: fallbackOccurred,
                  fallback_reason: fallbackReason,
                };
              }
              isFirst = false;
              await sseStream.writeSSE({ data: JSON.stringify(chunkData) });
            }
          } else if (ev.type === 'interrupted') {
            if (isFirst && plan.deterministicFallbackText) {
              const detFallback = plan.deterministicFallbackText;
              await sseStream.writeSSE({
                data: JSON.stringify({
                  id: completionId,
                  object: 'chat.completion.chunk',
                  created: createdTimestamp,
                  model: 'ayushlm-v1',
                  choices: [{ index: 0, delta: { role: 'assistant', content: detFallback }, finish_reason: null }],
                  ...(plan.citations.length > 0 ? { citations: plan.citations } : {}),
                  ayushlm_metadata: {
                    route: plan.route,
                    policy_route: plan.policyRoute,
                    provider: 'deterministic',
                    foundation_model: 'd1-fallback',
                    routing_reason: plan.routingReason,
                    fallback_occurred: true,
                    fallback_reason: ev.errorMessage || 'all_external_providers_unavailable',
                  },
                }),
              });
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
              return;
            }
            // Do not splice a second provider answer; flush clean partial buffer and signal explicit retry
            const safePending = sanitizer.flush();
            if (safePending && !isFirst) {
              await sseStream.writeSSE({
                data: JSON.stringify({
                  id: completionId,
                  object: 'chat.completion.chunk',
                  created: createdTimestamp,
                  model: 'ayushlm-v1',
                  choices: [{ index: 0, delta: { content: safePending }, finish_reason: null }],
                }),
              });
            }
            await sseStream.writeSSE({
              data: JSON.stringify({
                error: {
                  message: ev.errorMessage || 'Stream interrupted before completion. Please retry.',
                  type: 'interrupted_stream',
                  retryable: true,
                  provider: activeProvider,
                  finish_reason: ev.finishReason || 'interrupted',
                },
              }),
            });
            return;
          } else if (ev.type === 'done') {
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
              if (isFirst) {
                if (plan.citations.length > 0) tailChunk.citations = plan.citations;
                tailChunk.ayushlm_metadata = {
                  route: plan.route,
                  policy_route: plan.policyRoute,
                  provider: activeProvider,
                  foundation_model: activeModel,
                  routing_reason: plan.routingReason,
                  fallback_occurred: fallbackOccurred,
                  fallback_reason: fallbackReason,
                };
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
                choices: [{ index: 0, delta: {}, finish_reason: ev.finishReason || 'stop' }],
                ...(ev.usage
                  ? {
                      usage: {
                        prompt_tokens: ev.usage.promptTokens,
                        completion_tokens: ev.usage.completionTokens,
                        total_tokens: ev.usage.totalTokens,
                        ...(ev.usage.reasoningTokens !== undefined
                          ? { reasoning_tokens: ev.usage.reasoningTokens }
                          : {}),
                      },
                    }
                  : {}),
                ayushlm_metadata: {
                  route: plan.route,
                  policy_route: plan.policyRoute,
                  provider: activeProvider,
                  foundation_model: activeModel,
                  routing_reason: plan.routingReason,
                  fallback_occurred: fallbackOccurred,
                  fallback_reason: fallbackReason,
                },
              }),
            });
            await sseStream.writeSSE({ data: '[DONE]' });
            return;
          }
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
        await sseStream.writeSSE({
          data: JSON.stringify({
            error: {
              message: `Inference stream failed: ${err?.message || 'Unknown error'}`,
              type: 'server_error',
              retryable: true,
            },
          }),
        });
      }
    });
  }

  // Non-streaming completion with bounded fallback + output guardrails
  try {
    const exec = await executeWithFallback({
      registry,
      db: dbAdapter,
      config,
      primary,
      fallback: plan.fallbackTarget,
      messages: inferenceMessages,
      privacyMessages: messages,
      privacyContext,
      route: plan.route,
      policyRoute: plan.policyRoute,
      signal: c.req.raw?.signal,
    });

    const validated = validateAndSanitizeResponse(exec.response.content, {
      userQuery: plan.userQuery,
      language: plan.language,
      finishReason: exec.response.finishReason,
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
          finish_reason: exec.response.finishReason,
        },
      ],
      usage: {
        prompt_tokens: exec.response.usage?.promptTokens || 0,
        completion_tokens: exec.response.usage?.completionTokens || 0,
        total_tokens: exec.response.usage?.totalTokens || 0,
      },
      ayushlm_metadata: {
        route: plan.route,
        policy_route: plan.policyRoute,
        intent: plan.planMeta.intent,
        abstained: false,
        provider: exec.usedProviderId,
        foundation_model: exec.usedModelId,
        routing_reason: exec.routingReason,
        fallback_occurred: exec.fallbackOccurred,
        fallback_reason: exec.fallbackReason,
        rate_limit_outcome: exec.rateLimitOutcome,
        latency_ms: exec.durationMs,
        sources: plan.citations,
        guardrails: validated.flags,
      },
    });
  } catch (err: any) {
    if (plan.deterministicFallbackText) {
      return c.json({
        id: completionId,
        object: 'chat.completion',
        created: createdTimestamp,
        model: 'ayushlm-v1',
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: plan.deterministicFallbackText },
            finish_reason: 'stop',
          },
        ],
        ayushlm_metadata: {
          route: plan.route,
          policy_route: plan.policyRoute,
          intent: plan.planMeta.intent,
          abstained: false,
          provider: 'deterministic',
          foundation_model: 'd1-fallback',
          routing_reason: plan.routingReason,
          fallback_occurred: true,
          fallback_reason: err?.message || 'all_external_providers_unavailable',
          sources: plan.citations,
        },
      });
    }
    return c.json(
      {
        error: {
          message: `Inference provider unavailable: ${err?.message || 'Please retry shortly.'}`,
          type: 'service_unavailable',
          code: 'provider_error',
          retryable: true,
        },
      },
      503
    );
  }
}

chatRouter.post('/chat/completions', (c) => handleChatCompletion(c, { forcePublic: false }));
chatRouter.post('/public/chat/completions', (c) => handleChatCompletion(c, { forcePublic: true }));

// 3. POST /v1/public/chat (Simplified Public Endpoint sharing Unified Multi-Provider Engine)
chatRouter.post('/public/chat', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const messages = normalizeLegacyChatMessages(body);

  if (messages.length === 0) {
    return c.json({ error: 'Missing required field: "message"' }, 400);
  }

  const startTime = Date.now();
  const dbAdapter = createDbAdapter(c.env.DB);
  const { config, registry } = await resolveInferenceRuntime(c.env, dbAdapter);

  const plan = await planHybridResponse({
    messages,
    allowedVisibility: ['public'],
    db: dbAdapter,
    isOwnerMode: false,
    env: c.env,
    config,
    registry,
  });

  if (plan.deterministicText !== undefined) {
    await recordInferenceTelemetry(dbAdapter, {
      providerId: plan.planMeta.provider || 'deterministic',
      foundationModel: plan.planMeta.foundationModel || 'rule-engine',
      route: plan.route,
      policyRoute: plan.policyRoute,
      routingReason: plan.routingReason,
      fallbackOccurred: false,
      deterministicBypass: true,
      latencyMs: Date.now() - startTime,
    });

    return c.json({
      answer: plan.deterministicText,
      abstained: plan.abstained,
      route: plan.route,
      policy_route: plan.policyRoute,
      provider: plan.planMeta.provider || 'deterministic',
      foundation_model: plan.planMeta.foundationModel || 'rule-engine',
      routing_reason: plan.routingReason,
      fallback_occurred: false,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  }

  const primary = plan.primaryTarget || {
    providerId: 'ollama' as const,
    modelId: config.ollamaModel,
    options: plan.inferenceOptions || {},
    routingReason: plan.routingReason || 'default_ollama',
  };
  const privacyContext = plan.externalPrivacyContext || {
    containsPrivateKnowledge: !plan.isGeneralQuery,
    containsApprovedPublicKnowledge: false,
    isOwnerConversation: false,
    hasPrivateOrPersonalHistory: !plan.isGeneralQuery,
    isGeneralConversation: plan.isGeneralQuery,
  };

  try {
    const exec = await executeWithFallback({
      registry,
      db: dbAdapter,
      config,
      primary,
      fallback: plan.fallbackTarget,
      messages: plan.inferenceMessages || messages,
      privacyMessages: messages,
      privacyContext,
      route: plan.route,
      policyRoute: plan.policyRoute,
    });

    const validated = validateAndSanitizeResponse(exec.response.content, {
      userQuery: plan.userQuery,
      language: plan.language,
      finishReason: exec.response.finishReason,
      isGeneralQuery: plan.isGeneralQuery,
    });

    return c.json({
      answer: validated.cleanText,
      abstained: false,
      route: plan.route,
      policy_route: plan.policyRoute,
      provider: exec.usedProviderId,
      foundation_model: exec.usedModelId,
      routing_reason: exec.routingReason,
      fallback_occurred: exec.fallbackOccurred,
      fallback_reason: exec.fallbackReason,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  } catch (err: any) {
    if (plan.deterministicFallbackText) {
      return c.json({
        answer: plan.deterministicFallbackText,
        abstained: false,
        route: plan.route,
        policy_route: plan.policyRoute,
        provider: 'deterministic',
        foundation_model: 'd1-fallback',
        routing_reason: plan.routingReason,
        fallback_occurred: true,
        fallback_reason: err?.message || 'all_external_providers_unavailable',
        intent: plan.planMeta.intent,
        sources: plan.citations,
        latency_ms: Date.now() - startTime,
      });
    }
    return c.json({
      answer: plan.isGeneralQuery
        ? 'The inference engines are temporarily busy—please retry your question in a moment.'
        : formatHelpfulUncertainty(plan.userQuery, plan.language),
      abstained: true,
      error: err?.message || 'Inference temporarily unavailable.',
      latency_ms: Date.now() - startTime,
    });
  }
});

// 4. POST /v1/owner/chat (Protected Owner-Only Chat sharing Unified Multi-Provider Engine)
chatRouter.post('/owner/chat', requireOwner(), async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const messages = normalizeLegacyChatMessages(body);

  if (messages.length === 0) {
    return c.json({ error: 'Missing required field: "message"' }, 400);
  }

  const startTime = Date.now();
  const dbAdapter = createDbAdapter(c.env.DB);
  const { config, registry } = await resolveInferenceRuntime(c.env, dbAdapter);

  const plan = await planHybridResponse({
    messages,
    allowedVisibility: ['public', 'private'],
    db: dbAdapter,
    isOwnerMode: true,
    env: c.env,
    config,
    registry,
  });

  if (plan.deterministicText !== undefined) {
    await recordInferenceTelemetry(dbAdapter, {
      providerId: plan.planMeta.provider || 'deterministic',
      foundationModel: plan.planMeta.foundationModel || 'rule-engine',
      route: plan.route,
      policyRoute: plan.policyRoute,
      routingReason: plan.routingReason,
      fallbackOccurred: false,
      deterministicBypass: true,
      latencyMs: Date.now() - startTime,
    });

    return c.json({
      answer: plan.deterministicText,
      abstained: plan.abstained,
      route: plan.route,
      policy_route: plan.policyRoute,
      provider: plan.planMeta.provider || 'deterministic',
      foundation_model: plan.planMeta.foundationModel || 'rule-engine',
      routing_reason: plan.routingReason,
      fallback_occurred: false,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  }

  const primary = plan.primaryTarget || {
    providerId: 'ollama' as const,
    modelId: config.ollamaModel,
    options: plan.inferenceOptions || {},
    routingReason: plan.routingReason || 'default_ollama',
  };
  const privacyContext = plan.externalPrivacyContext || {
    containsPrivateKnowledge: true,
    containsApprovedPublicKnowledge: false,
    isOwnerConversation: true,
    hasPrivateOrPersonalHistory: true,
    isGeneralConversation: false,
  };

  try {
    const exec = await executeWithFallback({
      registry,
      db: dbAdapter,
      config,
      primary,
      fallback: plan.fallbackTarget,
      messages: plan.inferenceMessages || messages,
      privacyMessages: messages,
      privacyContext,
      route: plan.route,
      policyRoute: plan.policyRoute,
    });

    const validated = validateAndSanitizeResponse(exec.response.content, {
      userQuery: plan.userQuery,
      language: plan.language,
      finishReason: exec.response.finishReason,
      isGeneralQuery: plan.isGeneralQuery,
    });

    return c.json({
      answer: validated.cleanText,
      abstained: false,
      route: plan.route,
      policy_route: plan.policyRoute,
      provider: exec.usedProviderId,
      foundation_model: exec.usedModelId,
      routing_reason: exec.routingReason,
      fallback_occurred: exec.fallbackOccurred,
      fallback_reason: exec.fallbackReason,
      intent: plan.planMeta.intent,
      sources: plan.citations,
      latency_ms: Date.now() - startTime,
    });
  } catch (err: any) {
    if (plan.deterministicFallbackText) {
      return c.json({
        answer: plan.deterministicFallbackText,
        abstained: false,
        route: plan.route,
        policy_route: plan.policyRoute,
        provider: 'deterministic',
        foundation_model: 'd1-fallback',
        routing_reason: plan.routingReason,
        fallback_occurred: true,
        fallback_reason: err?.message || 'all_external_providers_unavailable',
        intent: plan.planMeta.intent,
        sources: plan.citations,
        latency_ms: Date.now() - startTime,
      });
    }
    return c.json(
      {
        error: `Inference failed: ${err?.message || 'Unknown error'}`,
        latency_ms: Date.now() - startTime,
      },
      500
    );
  }
});
