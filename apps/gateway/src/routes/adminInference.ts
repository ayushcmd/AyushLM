import { getOrUpdateRegistry } from '../inference/runtime.js';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireOwner } from '../middleware/scopes.js';
import type { Env } from '../index.js';
import { resolveInferenceConfig } from '../config/inferenceConfig.js';
import { resolveVoiceConfig } from '../config/voiceConfig.js';
import { getActiveVoiceSessionCount, getLastVoiceErrorCategory, getLastVoiceSuccessAt } from '../voice/sessionManager.js';
import {
  getInferenceSettings,
  getProviderDayUsage,
  getInferenceUsageDashboard,
  hasWorkersAiNeuronSchema,
  updateInferenceSettings,
} from '../inference/usage.js';

export const adminInferenceRouter = new Hono<{ Bindings: Env }>();

// Strictly enforce Owner authentication across all inference control plane routes
adminInferenceRouter.use('*', requireOwner());

const UpdateSettingsSchema = z.object({
  routing_mode: z.enum(['auto', 'prefer_gemini', 'prefer_qwen', 'prefer_groq', 'local_only', 'groq_only']).optional(),
  fallback_enabled: z.boolean().optional(),
  allow_public_knowledge_external: z.boolean().optional(),
  allow_private_external: z.boolean().optional(),
  groq_enabled: z.boolean().optional(),
  ollama_enabled: z.boolean().optional(),
  gemini_enabled: z.boolean().optional(),
  gemini_allow_public_knowledge: z.boolean().optional(),
  workers_ai_enabled: z.boolean().optional(),
  workers_ai_allow_public_knowledge: z.boolean().optional(),
  workers_ai_daily_neuron_limit: z.number().int().min(100).max(10000).optional(),
  groq_model: z.string().regex(/^[a-zA-Z0-9/_.-]{3,64}$/).optional(),
  groq_advanced_model: z.string().regex(/^[a-zA-Z0-9/_.-]{3,64}$/).optional(),
  groq_rpm_limit: z.number().int().min(1).max(1000).optional(),
  groq_rpd_limit: z.number().int().min(1).max(100000).optional(),
  groq_tpm_limit: z.number().int().min(100).max(5000000).optional(),
  groq_tpd_limit: z.number().int().min(1000).max(50000000).optional(),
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

// GET /v1/admin/inference — Owner-only view of provider health, quotas, privacy posture & telemetry
adminInferenceRouter.get('/', async (c) => {
  const dbAdapter = createDbAdapter(c.env.DB);
  const dbSettings = await getInferenceSettings(dbAdapter);
  const config = resolveInferenceConfig(c.env, dbSettings);
  const registry = getOrUpdateRegistry(config);

  const [providers, dashboard, voiceDayUsage] = await Promise.all([
    registry.inspectAllMetadata(),
    getInferenceUsageDashboard(dbAdapter, config),
    getProviderDayUsage(dbAdapter, 'gemini_live'),
  ]);
  const voiceConfig = resolveVoiceConfig(c.env);

  const providerUsage = new Map(await Promise.all(providers.map(async provider =>
    [provider.providerId, await getProviderDayUsage(dbAdapter, provider.providerId)] as const)));

  return c.json({
    settings: {
      environment: config.isProduction ? 'production' : 'development',
      routing_mode: config.routingMode,
      fallback_enabled: config.fallbackEnabled,
      allow_public_knowledge_external: config.allowPublicKnowledgeExternal,
      allow_private_data_external: config.allowPrivateDataExternal,
      groq_enabled: config.groqEnabled,
      groq_configured: config.groqConfigured,
      groq_key_status: config.groqConfigured ? 'configured' : 'not_configured',
      ollama_enabled: config.ollamaEnabled,
      gemini_enabled: Boolean(config.additionalProviders?.gemini?.enabled),
      gemini_model: config.additionalProviders?.gemini?.model || 'gemini-3.8-flash',
      gemini_allow_public_knowledge: Boolean(config.additionalProviders?.gemini?.allowPublicKnowledge),
      workers_ai_enabled: Boolean(config.workersAi?.enabled),
      workers_ai_configured: Boolean(config.workersAi?.configured),
      workers_ai_model: config.workersAi?.model || '@cf/zai-org/glm-4.7-flash',
      workers_ai_allow_public_knowledge: Boolean(config.workersAi?.allowPublicKnowledge),
      workers_ai_daily_neuron_limit: config.workersAi?.dailyNeuronLimit || 10000,
      groq_model: config.groqModel,
      groq_advanced_model: config.groqAdvancedModel,
      groq_limits: config.groqLimits,
      ollama_model: config.ollamaModel,
      // Never return raw secret or endpoint credentials
      local_dev_vars_hint: 'Configure GROQ_API_KEY and GEMINI_API_KEY in apps/gateway/.dev.vars (local) or Wrangler Secrets (production); Workers AI uses native env.AI binding.',
    },
    providers: providers.map(provider => {
      const additional = config.additionalProviders?.[provider.providerId as 'gemini' | 'openrouter'];
      const isWorkersAi = provider.providerId === 'workers_ai';
      const usage = providerUsage.get(provider.providerId) || null;
      const effectiveRpd = provider.rateLimits ? Math.max(1, Math.floor(provider.rateLimits.rpd * 0.9)) : null;
      const effectiveTpd = provider.rateLimits ? Math.max(100, Math.floor(provider.rateLimits.tpd * 0.9)) : null;
      const effectiveNeurons = isWorkersAi && config.workersAi ? Math.max(10, Math.floor(config.workersAi.dailyNeuronLimit * 0.9)) : null;
      const publicAllowed =
        provider.providerId === 'groq'
          ? config.allowPublicKnowledgeExternal
          : provider.providerId === 'gemini'
            ? Boolean(additional?.allowPublicKnowledge)
            : isWorkersAi
              ? Boolean(config.workersAi?.allowPublicKnowledge)
              : false;
      const configured =
        additional?.configured ??
        (isWorkersAi
          ? Boolean(config.workersAi?.configured)
          : provider.providerId === 'groq'
            ? config.groqConfigured
            : true);
      const eligibilityReason =
        additional?.eligibilityReason ?? (isWorkersAi ? config.workersAi?.eligibilityReason : undefined);
      return {
        ...provider,
        configured,
        eligibility_reason: eligibilityReason,
        public_knowledge_allowed: publicAllowed,
        private_data_allowed: false,
        last_error_category: registry.getLastErrorCategory(provider.providerId),
        availability_checked:
          provider.providerId === 'groq' ||
          isWorkersAi ||
          Boolean(registry.getLastSuccessAt(provider.providerId)),
        last_success_at: registry.getLastSuccessAt(provider.providerId) || null,
        last_latency_ms: registry.getLastLatencyMs(provider.providerId) ?? null,
        day_usage: usage,
        remaining_capacity: usage
          ? {
              requests: effectiveRpd !== null ? Math.max(0, effectiveRpd - usage.requests) : null,
              tokens: effectiveTpd !== null ? Math.max(0, effectiveTpd - usage.totalTokens) : null,
              neurons:
                effectiveNeurons !== null && usage.neuronsUsed !== undefined
                  ? Math.max(0, Math.round((effectiveNeurons - usage.neuronsUsed) * 100) / 100)
                  : null,
            }
          : null,
      };
    }),
    usage: dashboard,
    voice: {
      enabled: voiceConfig.enabled,
      configured: voiceConfig.configured,
      provider: voiceConfig.provider,
      model: voiceConfig.model,
      live_free_tier_verified: voiceConfig.liveFreeTierVerified,
      eligible: voiceConfig.eligible,
      eligibility_reason: voiceConfig.eligibilityReason,
      availability_checked: Boolean(getLastVoiceSuccessAt()),
      last_success_at: getLastVoiceSuccessAt(),
      public_knowledge_allowed: voiceConfig.allowPublicKnowledge,
      private_data_allowed: voiceConfig.allowPrivateData,
      knowledge_only: voiceConfig.knowledgeOnly,
      max_session_seconds: voiceConfig.maxSessionSeconds,
      idle_timeout_seconds: voiceConfig.idleTimeoutSeconds,
      max_concurrent_per_visitor: voiceConfig.maxConcurrentPerVisitor,
      max_concurrent_global: voiceConfig.maxConcurrentGlobal,
      limits: voiceConfig.limits,
      effective_limits: voiceConfig.effectiveLimits,
      active_sessions: getActiveVoiceSessionCount(),
      day_usage: voiceDayUsage || null,
      last_error_category: getLastVoiceErrorCategory(),
    },
    privacy_policy: {
      private_knowledge_external_allowed: config.allowPrivateDataExternal,
      public_knowledge_external_approved: config.allowPublicKnowledgeExternal,
      external_data_retention_note:
        'Check Groq Console Data Controls regarding transient operational logs / Zero Data Retention before enabling external knowledge sharing.',
    },
  });
});

// PUT /v1/admin/inference/settings — Owner-only updates to routing, fallback, budgets & explicit public knowledge opt-in
adminInferenceRouter.put('/settings', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = UpdateSettingsSchema.safeParse(body);

  if (!parsed.success) {
    return c.json(
      {
        error: {
          message: 'Invalid inference settings payload.',
          details: parsed.error.issues,
        },
      },
      400
    );
  }

  // Strictly block toggling private knowledge external processing via runtime web requests
  if (parsed.data.allow_private_external === true) {
    return c.json(
      {
        error: {
          message:
            'Private knowledge records cannot be opened for external third-party providers via HTTP settings.',
          code: 'privacy_boundary_locked',
        },
      },
      403
    );
  }

  const dbAdapter = createDbAdapter(c.env.DB);
  if (parsed.data.workers_ai_enabled === true && !(await hasWorkersAiNeuronSchema(dbAdapter))) {
    return c.json(
      {
        error: {
          message:
            'Workers AI neuron accounting schema (migration 0005) is missing. Apply migration 0005 before enabling Workers AI.',
          code: 'workers_ai_schema_missing',
        },
      },
      409
    );
  }
  const { allow_private_external: _ignored, ...safePatch } = parsed.data;
  await updateInferenceSettings(dbAdapter, safePatch);

  const dbSettings = await getInferenceSettings(dbAdapter);
  const updatedConfig = resolveInferenceConfig(c.env, dbSettings);

  return c.json({
    updated: true,
    settings: {
      environment: updatedConfig.isProduction ? 'production' : 'development',
      routing_mode: updatedConfig.routingMode,
      fallback_enabled: updatedConfig.fallbackEnabled,
      allow_public_knowledge_external: updatedConfig.allowPublicKnowledgeExternal,
      allow_private_data_external: updatedConfig.allowPrivateDataExternal,
      groq_enabled: updatedConfig.groqEnabled,
      groq_configured: updatedConfig.groqConfigured,
      ollama_enabled: updatedConfig.ollamaEnabled,
      gemini_enabled: Boolean(updatedConfig.additionalProviders?.gemini?.enabled),
      gemini_model: updatedConfig.additionalProviders?.gemini?.model || 'gemini-3.8-flash',
      gemini_allow_public_knowledge: Boolean(updatedConfig.additionalProviders?.gemini?.allowPublicKnowledge),
      workers_ai_enabled: Boolean(updatedConfig.workersAi?.enabled),
      workers_ai_model: updatedConfig.workersAi?.model || '@cf/zai-org/glm-4.7-flash',
      workers_ai_allow_public_knowledge: Boolean(updatedConfig.workersAi?.allowPublicKnowledge),
      workers_ai_daily_neuron_limit: updatedConfig.workersAi?.dailyNeuronLimit || 10000,
      groq_model: updatedConfig.groqModel,
      groq_advanced_model: updatedConfig.groqAdvancedModel,
      groq_limits: updatedConfig.groqLimits,
      ollama_model: updatedConfig.ollamaModel,
    },
  });
});
