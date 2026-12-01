import { randomUUID } from 'node:crypto';
import type { DatabaseQuerier } from '../retrieval/engine.js';
import type {
  InferenceSettingsRow,
  ResolvedInferenceConfig,
  RoutingStrategy,
} from '../config/inferenceConfig.js';

import { estimateWorkersAiNeurons } from './workersAi.js';

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  outcome: 'ok' | 'local_budget_exhausted';
  minuteKey: string;
  dayKey: string;
  remainingDailyRequests: number;
  remainingMinuteRequests: number;
  remainingDailyTokens: number;
  remainingDailyNeurons?: number;
}

export interface TelemetryEventInput {
  providerId: string;
  foundationModel: string;
  route: string;
  policyRoute: string;
  routingReason: string;
  fallbackOccurred: boolean;
  fallbackReason?: string;
  deterministicBypass: boolean;
  latencyMs: number;
  ttftMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  rateLimitOutcome?: string;
  errorCategory?: string;
}

export function getWindowKeys(now = new Date(), providerId = 'groq'): { minuteKey: string; dayKey: string } {
  const iso = now.toISOString();
  return {
    dayKey: providerId === 'gemini' || providerId === 'gemini_live'
      ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
      : iso.slice(0, 10), // Gemini RPD resets at midnight Pacific.
    minuteKey: iso.slice(0, 16), // YYYY-MM-DDTHH:MM
  };
}

export async function getInferenceSettings(db?: DatabaseQuerier | null): Promise<Partial<InferenceSettingsRow> | null> {
  if (!db) return null;
  try {
    const rows = await db.query<InferenceSettingsRow>(
      `SELECT routing_mode, fallback_enabled, allow_public_knowledge_external, allow_private_external, groq_enabled, ollama_enabled, gemini_enabled, gemini_allow_public_knowledge, workers_ai_enabled, workers_ai_allow_public_knowledge, workers_ai_daily_neuron_limit, groq_model, groq_advanced_model, groq_rpm_limit, groq_rpd_limit, groq_tpm_limit, groq_tpd_limit, updated_at FROM inference_settings WHERE id = 'default' LIMIT 1;`
    );
    return rows[0] || null;
  } catch {
    try {
      const rows = await db.query<InferenceSettingsRow>(
        `SELECT routing_mode, fallback_enabled, allow_public_knowledge_external, allow_private_external, groq_enabled, ollama_enabled, groq_model, groq_advanced_model, groq_rpm_limit, groq_rpd_limit, groq_tpm_limit, groq_tpd_limit, updated_at FROM inference_settings WHERE id = 'default' LIMIT 1;`
      );
      return rows[0] || null;
    } catch {
      try {
        const rows = await db.query<InferenceSettingsRow>(
          `SELECT routing_mode, fallback_enabled, allow_public_knowledge_external, allow_private_external, groq_enabled, groq_model, groq_advanced_model, groq_rpm_limit, groq_rpd_limit, groq_tpm_limit, groq_tpd_limit, updated_at FROM inference_settings WHERE id = 'default' LIMIT 1;`
        );
        return rows[0] || null;
      } catch {
        // Graceful compatibility for mock DBs without migration 0003
        return null;
      }
    }
  }
}

export async function updateInferenceSettings(
  db: DatabaseQuerier,
  patch: Partial<{
    routing_mode: RoutingStrategy;
    fallback_enabled: boolean;
    allow_public_knowledge_external: boolean;
    groq_enabled: boolean;
    ollama_enabled: boolean;
    gemini_enabled: boolean;
    gemini_allow_public_knowledge: boolean;
    workers_ai_enabled: boolean;
    workers_ai_allow_public_knowledge: boolean;
    workers_ai_daily_neuron_limit: number;
    groq_model: string;
    groq_advanced_model: string;
    groq_rpm_limit: number;
    groq_rpd_limit: number;
    groq_tpm_limit: number;
    groq_tpd_limit: number;
  }>
): Promise<Partial<InferenceSettingsRow> | null> {
  await db.query(`INSERT OR IGNORE INTO inference_settings (id) VALUES ('default');`);
  const existing = (await getInferenceSettings(db)) || {};

  const nextRouting = patch.routing_mode || (existing.routing_mode as RoutingStrategy) || 'auto';
  const nextFallback = patch.fallback_enabled !== undefined ? (patch.fallback_enabled ? 1 : 0) : (existing.fallback_enabled ?? 1);
  const nextPublicExt =
    patch.allow_public_knowledge_external !== undefined
      ? (patch.allow_public_knowledge_external ? 1 : 0)
      : (existing.allow_public_knowledge_external ?? 0);
  const nextGroqEnabled =
    patch.groq_enabled !== undefined ? (patch.groq_enabled ? 1 : 0) : (existing.groq_enabled ?? 1);

  const nextModel = patch.groq_model || existing.groq_model || 'openai/gpt-oss-120b';
  const nextAdvModel = patch.groq_advanced_model || existing.groq_advanced_model || 'openai/gpt-oss-120b';
  const nextRpm = patch.groq_rpm_limit ?? existing.groq_rpm_limit ?? 30;
  const nextRpd = patch.groq_rpd_limit ?? existing.groq_rpd_limit ?? 1000;
  const nextTpm = patch.groq_tpm_limit ?? existing.groq_tpm_limit ?? 8000;
  const nextTpd = patch.groq_tpd_limit ?? existing.groq_tpd_limit ?? 200000;

  // Enforce allow_private_external locked at 0 from runtime API updates
  await db.query(
    `UPDATE inference_settings SET routing_mode = ?, fallback_enabled = ?, allow_public_knowledge_external = ?, allow_private_external = 0, groq_enabled = ?, groq_model = ?, groq_advanced_model = ?, groq_rpm_limit = ?, groq_rpd_limit = ?, groq_tpm_limit = ?, groq_tpd_limit = ?, updated_at = datetime('now') WHERE id = 'default';`,
    [
      nextRouting,
      nextFallback,
      nextPublicExt,
      nextGroqEnabled,
      nextModel,
      nextAdvModel,
      nextRpm,
      nextRpd,
      nextTpm,
      nextTpd,
    ]
  );

  if (patch.ollama_enabled !== undefined) {
    try {
      await db.query(`UPDATE inference_settings SET ollama_enabled = ? WHERE id = 'default';`, [
        patch.ollama_enabled ? 1 : 0,
      ]);
    } catch {
      // Ignore if running against a test schema prior to migration 0004
    }
  }

  if (
    patch.gemini_enabled !== undefined ||
    patch.gemini_allow_public_knowledge !== undefined ||
    patch.workers_ai_enabled !== undefined ||
    patch.workers_ai_allow_public_knowledge !== undefined ||
    patch.workers_ai_daily_neuron_limit !== undefined
  ) {
    try {
      const nextGemEnabled = patch.gemini_enabled !== undefined ? (patch.gemini_enabled ? 1 : 0) : (existing.gemini_enabled ?? 1);
      const nextGemPublic = patch.gemini_allow_public_knowledge !== undefined ? (patch.gemini_allow_public_knowledge ? 1 : 0) : (existing.gemini_allow_public_knowledge ?? 0);
      const nextCfEnabled = patch.workers_ai_enabled !== undefined ? (patch.workers_ai_enabled ? 1 : 0) : (existing.workers_ai_enabled ?? 1);
      const nextCfPublic = patch.workers_ai_allow_public_knowledge !== undefined ? (patch.workers_ai_allow_public_knowledge ? 1 : 0) : (existing.workers_ai_allow_public_knowledge ?? 0);
      const nextCfNeurons = patch.workers_ai_daily_neuron_limit ?? existing.workers_ai_daily_neuron_limit ?? 10000;
      await db.query(
        `UPDATE inference_settings SET gemini_enabled = ?, gemini_allow_public_knowledge = ?, workers_ai_enabled = ?, workers_ai_allow_public_knowledge = ?, workers_ai_daily_neuron_limit = ? WHERE id = 'default';`,
        [nextGemEnabled, nextGemPublic, nextCfEnabled, nextCfPublic, nextCfNeurons]
      );
    } catch {
      // Ignore if running against a test schema prior to migration 0005
    }
  }

  return getInferenceSettings(db);
}

/**
 * Checks and atomically reserves estimated free-tier provider budget in D1 with a safety margin.
 * Protects against concurrency burst overshoots and allows safe usage reconciliation afterward.
 */
export async function reserveProviderQuota(
  db: DatabaseQuerier | undefined | null,
  params: {
    providerId: string;
    modelId: string;
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
    limits: { rpm: number; rpd: number; tpm: number; tpd: number };
    dailyNeuronLimit?: number;
    safetyMarginPct?: number;
    now?: Date;
  }
): Promise<QuotaCheckResult> {
  const { minuteKey, dayKey } = getWindowKeys(params.now, params.providerId);
  const margin = params.safetyMarginPct ?? 10; // Reserve 10% headroom cleanly
  const scale = (100 - margin) / 100;

  const effectiveRpm = Math.max(1, Math.floor(params.limits.rpm * scale));
  const effectiveRpd = Math.max(1, Math.floor(params.limits.rpd * scale));
  const effectiveTpm = Math.max(100, Math.floor(params.limits.tpm * scale));
  const effectiveTpd = Math.max(100, Math.floor(params.limits.tpd * scale));
  const isWorkersAi = params.providerId === 'workers_ai';
  const clampedNeuronLimit = isWorkersAi
    ? Math.min(10000, Math.max(100, params.dailyNeuronLimit || 10000))
    : undefined;
  const effectiveNeurons = clampedNeuronLimit !== undefined
    ? Math.min(9000, Math.max(10, Math.floor(clampedNeuronLimit * scale)))
    : undefined;
  const estNeurons = isWorkersAi
    ? estimateWorkersAiNeurons(params.modelId, params.estimatedInputTokens, params.estimatedOutputTokens)
    : 0;

  if (!db && (params.providerId === 'gemini' || params.providerId === 'gemini_live' || params.providerId === 'openrouter' || params.providerId === 'workers_ai')) {
    return { allowed: false, outcome: 'local_budget_exhausted', reason: 'quota_store_unavailable',
      minuteKey, dayKey, remainingDailyRequests: 0, remainingMinuteRequests: 0, remainingDailyTokens: 0,
      remainingDailyNeurons: isWorkersAi ? 0 : undefined };
  }
  // Self-hosted local Ollama is never externally billed
  if (params.providerId === 'ollama' || params.providerId === 'deterministic' || !db) {
    return {
      allowed: true,
      outcome: 'ok',
      minuteKey,
      dayKey,
      remainingDailyRequests: effectiveRpd,
      remainingMinuteRequests: effectiveRpm,
      remainingDailyTokens: effectiveTpd,
    };
  }

  const estimatedTotal = Math.max(1, params.estimatedInputTokens + params.estimatedOutputTokens);
  const minCounterId = `${params.providerId}:all:minute:${minuteKey}`;
  const dayCounterId = `${params.providerId}:all:day:${dayKey}`;

  try {
    // Ensure window rows exist atomically without overwrite
    await db.query(
      `INSERT OR IGNORE INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens) VALUES (?, ?, 'all', 'minute', ?, 0, 0, 0, 0);`,
      [minCounterId, params.providerId, minuteKey]
    );
    await db.query(
      `INSERT OR IGNORE INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens) VALUES (?, ?, 'all', 'day', ?, 0, 0, 0, 0);`,
      [dayCounterId, params.providerId, dayKey]
    );

    const rows = await db.query<{
      id: string;
      window_type: 'minute' | 'day';
      request_count: number;
      total_tokens: number;
    }>(
      `SELECT id, window_type, request_count, total_tokens FROM provider_usage_counters WHERE id IN (?, ?);`,
      [minCounterId, dayCounterId]
    );

    const minRow = rows.find((r) => r.window_type === 'minute') || { request_count: 0, total_tokens: 0 };
    const dayRow = rows.find((r) => r.window_type === 'day') || { request_count: 0, total_tokens: 0 };

    if (dayRow.request_count + 1 > effectiveRpd) {
      return {
        allowed: false,
        reason: `Daily request safety ceiling reached (${dayRow.request_count}/${effectiveRpd}).`,
        outcome: 'local_budget_exhausted',
        minuteKey,
        dayKey,
        remainingDailyRequests: 0,
        remainingMinuteRequests: Math.max(0, effectiveRpm - minRow.request_count),
        remainingDailyTokens: Math.max(0, effectiveTpd - dayRow.total_tokens),
      };
    }

    if (minRow.request_count + 1 > effectiveRpm) {
      return {
        allowed: false,
        reason: `Per-minute request safety ceiling reached (${minRow.request_count}/${effectiveRpm}).`,
        outcome: 'local_budget_exhausted',
        minuteKey,
        dayKey,
        remainingDailyRequests: Math.max(0, effectiveRpd - dayRow.request_count),
        remainingMinuteRequests: 0,
        remainingDailyTokens: Math.max(0, effectiveTpd - dayRow.total_tokens),
      };
    }

    if (dayRow.total_tokens + estimatedTotal > effectiveTpd || minRow.total_tokens + estimatedTotal > effectiveTpm) {
      return {
        allowed: false,
        reason: 'Configured token quota safety margin reached.',
        outcome: 'local_budget_exhausted',
        minuteKey,
        dayKey,
        remainingDailyRequests: Math.max(0, effectiveRpd - dayRow.request_count),
        remainingMinuteRequests: Math.max(0, effectiveRpm - minRow.request_count),
        remainingDailyTokens: Math.max(0, effectiveTpd - dayRow.total_tokens),
      };
    }

    let currentNeurons = 0;
    if (isWorkersAi && effectiveNeurons !== undefined) {
      let neuronRows: Array<{ neurons_used: number }>;
      try {
        neuronRows = await db.query<{ neurons_used: number }>(
          `SELECT neurons_used FROM provider_usage_counters WHERE id = ? LIMIT 1;`,
          [dayCounterId]
        );
      } catch {
        // Workers AI MUST fail closed when neuron schema/column is absent or unreadable
        return {
          allowed: false,
          reason: 'workers_ai_neuron_accounting_unavailable',
          outcome: 'local_budget_exhausted',
          minuteKey,
          dayKey,
          remainingDailyRequests: Math.max(0, effectiveRpd - dayRow.request_count),
          remainingMinuteRequests: Math.max(0, effectiveRpm - minRow.request_count),
          remainingDailyTokens: Math.max(0, effectiveTpd - dayRow.total_tokens),
          remainingDailyNeurons: 0,
        };
      }
      currentNeurons = neuronRows[0]?.neurons_used ?? 0;
      if (typeof neuronRows[0]?.neurons_used !== 'number' && neuronRows.length > 0) {
        return {
          allowed: false,
          reason: 'workers_ai_neuron_accounting_unavailable',
          outcome: 'local_budget_exhausted',
          minuteKey,
          dayKey,
          remainingDailyRequests: 0,
          remainingMinuteRequests: 0,
          remainingDailyTokens: 0,
          remainingDailyNeurons: 0,
        };
      }
      if (currentNeurons + estNeurons > effectiveNeurons) {
        return {
          allowed: false,
          reason: `Cloudflare Workers AI daily neuron safety ceiling reached (${currentNeurons.toFixed(1)}/${effectiveNeurons}).`,
          outcome: 'local_budget_exhausted',
          minuteKey,
          dayKey,
          remainingDailyRequests: Math.max(0, effectiveRpd - dayRow.request_count),
          remainingMinuteRequests: Math.max(0, effectiveRpm - minRow.request_count),
          remainingDailyTokens: Math.max(0, effectiveTpd - dayRow.total_tokens),
          remainingDailyNeurons: Math.max(0, effectiveNeurons - currentNeurons),
        };
      }
    }

    // Reserve requests + estimated tokens atomically using guard predicates in WHERE
    let updDay: Array<{ id: string }>;
    if (isWorkersAi && effectiveNeurons !== undefined) {
      try {
        updDay = await db.query<{ id: string }>(
          `UPDATE provider_usage_counters SET request_count = request_count + 1, total_tokens = total_tokens + ?, neurons_used = neurons_used + ?, updated_at = datetime('now') WHERE id = ? AND request_count < ? AND total_tokens + ? <= ? AND neurons_used + ? <= ? RETURNING id;`,
          [estimatedTotal, estNeurons, dayCounterId, effectiveRpd, estimatedTotal, effectiveTpd, estNeurons, effectiveNeurons]
        );
      } catch {
        return {
          allowed: false,
          reason: 'workers_ai_neuron_accounting_unavailable',
          outcome: 'local_budget_exhausted',
          minuteKey,
          dayKey,
          remainingDailyRequests: 0,
          remainingMinuteRequests: 0,
          remainingDailyTokens: 0,
          remainingDailyNeurons: 0,
        };
      }
    } else {
      updDay = await db.query<{ id: string }>(
        `UPDATE provider_usage_counters SET request_count = request_count + 1, total_tokens = total_tokens + ?, updated_at = datetime('now') WHERE id = ? AND request_count < ? AND total_tokens + ? <= ? RETURNING id;`,
        [estimatedTotal, dayCounterId, effectiveRpd, estimatedTotal, effectiveTpd]
      );
    }
    const updMin = await db.query<{ id: string }>(
      `UPDATE provider_usage_counters SET request_count = request_count + 1, total_tokens = total_tokens + ?, updated_at = datetime('now') WHERE id = ? AND request_count < ? AND total_tokens + ? <= ? RETURNING id;`,
      [estimatedTotal, minCounterId, effectiveRpm, estimatedTotal, effectiveTpm]
    );

    if (updDay.length === 0 || updMin.length === 0) {
      // Compensate partial reservation if one window won a race and the other lost
      if (updDay.length > 0 && updMin.length === 0) {
        await db.query(
          isWorkersAi
            ? `UPDATE provider_usage_counters SET request_count = MAX(0, request_count - 1), total_tokens = MAX(0, total_tokens - ?), neurons_used = MAX(0, neurons_used - ?) WHERE id = ?;`
            : `UPDATE provider_usage_counters SET request_count = MAX(0, request_count - 1), total_tokens = MAX(0, total_tokens - ?) WHERE id = ?;`,
          isWorkersAi ? [estimatedTotal, estNeurons, dayCounterId] : [estimatedTotal, dayCounterId]
        ).catch(() => {});
      } else if (updMin.length > 0 && updDay.length === 0) {
        await db.query(
          `UPDATE provider_usage_counters SET request_count = MAX(0, request_count - 1), total_tokens = MAX(0, total_tokens - ?) WHERE id = ?;`,
          [estimatedTotal, minCounterId]
        ).catch(() => {});
      }

      return {
        allowed: false,
        reason: isWorkersAi && updDay.length === 0 ? 'Cloudflare Workers AI concurrent neuron or quota ceiling reached.' : 'Concurrent provider quota limit reached.',
        outcome: 'local_budget_exhausted',
        minuteKey,
        dayKey,
        remainingDailyRequests: Math.max(0, effectiveRpd - dayRow.request_count),
        remainingMinuteRequests: Math.max(0, effectiveRpm - minRow.request_count),
        remainingDailyTokens: Math.max(0, effectiveTpd - dayRow.total_tokens),
        ...(isWorkersAi && effectiveNeurons !== undefined
          ? { remainingDailyNeurons: Math.max(0, effectiveNeurons - currentNeurons) }
          : {}),
      };
    }

    return {
      allowed: true,
      outcome: 'ok',
      minuteKey,
      dayKey,
      remainingDailyRequests: Math.max(0, effectiveRpd - (dayRow.request_count + 1)),
      remainingMinuteRequests: Math.max(0, effectiveRpm - (minRow.request_count + 1)),
      remainingDailyTokens: Math.max(0, effectiveTpd - (dayRow.total_tokens + estimatedTotal)),
      ...(isWorkersAi && effectiveNeurons !== undefined
        ? { remainingDailyNeurons: Math.max(0, effectiveNeurons - (currentNeurons + estNeurons)) }
        : {}),
    };
  } catch {
    if (params.providerId === 'gemini' || params.providerId === 'gemini_live' || params.providerId === 'openrouter' || params.providerId === 'workers_ai') {
      return { allowed: false, outcome: 'local_budget_exhausted', reason: 'quota_store_unavailable',
        minuteKey, dayKey, remainingDailyRequests: 0, remainingMinuteRequests: 0, remainingDailyTokens: 0,
        remainingDailyNeurons: isWorkersAi ? 0 : undefined };
    }
    // Allow execution smoothly when running against stripped unit-test mock DBs lacking migration 0003
    return {
      allowed: true,
      outcome: 'ok',
      minuteKey,
      dayKey,
      remainingDailyRequests: effectiveRpd,
      remainingMinuteRequests: effectiveRpm,
      remainingDailyTokens: effectiveTpd,
    };
  }
}

export async function reconcileProviderUsage(
  db: DatabaseQuerier | undefined | null,
  params: {
    providerId: string;
    modelId: string;
    minuteKey: string;
    dayKey: string;
    estimatedTokens: number;
    estimatedNeurons?: number;
    actualInputTokens: number;
    actualOutputTokens: number;
    usageKnown?: boolean;
    rateLimitHit?: boolean;
    fallbackOccurred?: boolean;
    errorOccurred?: boolean;
  }
): Promise<void> {
  if (!db) return;
  const usageKnown = params.usageKnown !== false;
  const actualTotal = Math.max(0, params.actualInputTokens + params.actualOutputTokens);
  // If upstream usage is unknown (abort, timeout, missing usage field), NEVER credit back conservative reservations
  const deltaTotal = usageKnown
    ? actualTotal - params.estimatedTokens
    : Math.max(0, actualTotal - params.estimatedTokens);
  const minCounterId = `${params.providerId}:all:minute:${params.minuteKey}`;
  const dayCounterId = `${params.providerId}:all:day:${params.dayKey}`;
  const modelDayId = `${params.providerId}:${params.modelId}:day:${params.dayKey}`;
  const isWorkersAi = params.providerId === 'workers_ai';
  const actualNeurons = isWorkersAi
    ? estimateWorkersAiNeurons(params.modelId, params.actualInputTokens, params.actualOutputTokens)
    : 0;
  const deltaNeurons = isWorkersAi
    ? usageKnown
      ? actualNeurons - (params.estimatedNeurons || 0)
      : Math.max(0, actualNeurons - (params.estimatedNeurons || 0))
    : 0;

  try {
    if (params.providerId !== 'ollama' && params.providerId !== 'deterministic') {
      for (const id of [minCounterId, dayCounterId]) {
        await db.query(
          `UPDATE provider_usage_counters SET input_tokens = input_tokens + ?, output_tokens = output_tokens + ?, total_tokens = MAX(0, total_tokens + ?), rate_limit_hits = rate_limit_hits + ?, fallback_count = fallback_count + ?, error_count = error_count + ?, updated_at = datetime('now') WHERE id = ?;`,
          [
            params.actualInputTokens,
            params.actualOutputTokens,
            deltaTotal,
            params.rateLimitHit ? 1 : 0,
            params.fallbackOccurred ? 1 : 0,
            params.errorOccurred ? 1 : 0,
            id,
          ]
        );
      }
      if (isWorkersAi && deltaNeurons !== 0) {
        await db.query(
          `UPDATE provider_usage_counters SET neurons_used = MAX(0, neurons_used + ?) WHERE id = ?;`,
          [deltaNeurons, dayCounterId]
        );
      }
    }

    // Track per-model daily aggregate for Studio breakdown
    await db.query(
      `INSERT INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens, rate_limit_hits, fallback_count, error_count, updated_at) VALUES (?, ?, ?, 'day', ?, 1, ?, ?, ?, ?, ?, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET request_count = request_count + 1, input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens, total_tokens = total_tokens + excluded.total_tokens, rate_limit_hits = rate_limit_hits + excluded.rate_limit_hits, fallback_count = fallback_count + excluded.fallback_count, error_count = error_count + excluded.error_count, updated_at = datetime('now');`,
      [
        modelDayId,
        params.providerId,
        params.modelId,
        params.dayKey,
        params.actualInputTokens,
        params.actualOutputTokens,
        actualTotal,
        params.rateLimitHit ? 1 : 0,
        params.fallbackOccurred ? 1 : 0,
        params.errorOccurred ? 1 : 0,
      ]
    );
    if (isWorkersAi) {
      await db.query(`UPDATE provider_usage_counters SET neurons_used = neurons_used + ? WHERE id = ?;`, [
        actualNeurons,
        modelDayId,
      ]);
    }
  } catch {
    // Ignore when mock DB omits migration 0003 tables
  }
}

/**
 * Reserves additional token budget during an active voice session in the current minute/day windows.
 * Fails closed when D1 is unavailable or when effective TPM/TPD ceilings would be exceeded.
 */
export async function reserveAdditionalVoiceTokens(
  db: DatabaseQuerier | undefined | null,
  params: {
    additionalTokens: number;
    limits: { tpm: number; tpd: number };
    safetyMarginPct?: number;
    now?: Date;
  }
): Promise<{ allowed: boolean; reason?: string; minuteKey: string; dayKey: string }> {
  const { minuteKey, dayKey } = getWindowKeys(params.now, 'gemini_live');
  if (!db) {
    return { allowed: false, reason: 'quota_store_unavailable', minuteKey, dayKey };
  }

  const tokens = Math.max(1, Math.ceil(params.additionalTokens));
  const margin = params.safetyMarginPct ?? 10;
  const scale = (100 - margin) / 100;
  const effectiveTpm = Math.max(100, Math.floor(params.limits.tpm * scale));
  const effectiveTpd = Math.max(100, Math.floor(params.limits.tpd * scale));

  const minCounterId = `gemini_live:all:minute:${minuteKey}`;
  const dayCounterId = `gemini_live:all:day:${dayKey}`;

  try {
    await db.query(
      `INSERT OR IGNORE INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens) VALUES (?, 'gemini_live', 'all', 'minute', ?, 0, 0, 0, 0);`,
      [minCounterId, minuteKey]
    );
    await db.query(
      `INSERT OR IGNORE INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens) VALUES (?, 'gemini_live', 'all', 'day', ?, 0, 0, 0, 0);`,
      [dayCounterId, dayKey]
    );

    const updDay = await db.query<{ id: string }>(
      `UPDATE provider_usage_counters SET total_tokens = total_tokens + ?, updated_at = datetime('now') WHERE id = ? AND total_tokens + ? <= ? RETURNING id;`,
      [tokens, dayCounterId, tokens, effectiveTpd]
    );
    const updMin = await db.query<{ id: string }>(
      `UPDATE provider_usage_counters SET total_tokens = total_tokens + ?, updated_at = datetime('now') WHERE id = ? AND total_tokens + ? <= ? RETURNING id;`,
      [tokens, minCounterId, tokens, effectiveTpm]
    );

    if (updDay.length === 0 || updMin.length === 0) {
      if (updDay.length > 0 && updMin.length === 0) {
        await db.query(
          `UPDATE provider_usage_counters SET total_tokens = MAX(0, total_tokens - ?) WHERE id = ?;`,
          [tokens, dayCounterId]
        ).catch(() => {});
      } else if (updMin.length > 0 && updDay.length === 0) {
        await db.query(
          `UPDATE provider_usage_counters SET total_tokens = MAX(0, total_tokens - ?) WHERE id = ?;`,
          [tokens, minCounterId]
        ).catch(() => {});
      }
      return {
        allowed: false,
        reason: updDay.length === 0 ? 'daily_token_budget_exhausted' : 'minute_token_budget_exhausted',
        minuteKey,
        dayKey,
      };
    }

    return { allowed: true, minuteKey, dayKey };
  } catch {
    return { allowed: false, reason: 'quota_store_unavailable', minuteKey, dayKey };
  }
}

export interface VoiceWindowReservation {
  minuteKey: string;
  dayKey: string;
  reservedTokens: number;
}

/**
 * Reconciles per-window voice token reservations without ever subtracting
 * unrelated sessions' accounted usage or double-counting across minute/day boundaries.
 */
export async function reconcileVoiceWindowReservations(
  db: DatabaseQuerier | undefined | null,
  params: {
    modelId: string;
    reservations: VoiceWindowReservation[];
    actualInputTokens: number;
    actualOutputTokens: number;
    usageKnown: boolean;
    rateLimitHit?: boolean;
    errorOccurred?: boolean;
  }
): Promise<void> {
  if (!db || params.reservations.length === 0) return;

  const actualTotal = Math.max(0, params.actualInputTokens + params.actualOutputTokens);
  const lastRes = params.reservations[params.reservations.length - 1];
  const primaryDayKey = lastRes.dayKey;

  try {
    if (params.usageKnown) {
      let remainingActual = actualTotal;
      let remainingIn = params.actualInputTokens;
      let remainingOut = params.actualOutputTokens;

      for (let i = 0; i < params.reservations.length; i++) {
        const entry = params.reservations[i];
        const isLast = i === params.reservations.length - 1;
        const allocatedTotal = isLast ? remainingActual : Math.min(remainingActual, entry.reservedTokens);
        remainingActual -= allocatedTotal;

        // Clamp delta so we never subtract more than this session reserved in this window
        const deltaTotal = Math.max(-entry.reservedTokens, allocatedTotal - entry.reservedTokens);
        const entryIn = isLast ? remainingIn : Math.min(remainingIn, allocatedTotal);
        remainingIn -= entryIn;
        const entryOut = isLast ? remainingOut : Math.max(0, allocatedTotal - entryIn);
        remainingOut -= entryOut;

        const minCounterId = `gemini_live:all:minute:${entry.minuteKey}`;
        const dayCounterId = `gemini_live:all:day:${entry.dayKey}`;
        for (const id of [minCounterId, dayCounterId]) {
          await db.query(
            `UPDATE provider_usage_counters SET input_tokens = input_tokens + ?, output_tokens = output_tokens + ?, total_tokens = MAX(0, total_tokens + ?), rate_limit_hits = rate_limit_hits + ?, error_count = error_count + ?, updated_at = datetime('now') WHERE id = ?;`,
            [entryIn, entryOut, deltaTotal, params.rateLimitHit ? 1 : 0, params.errorOccurred ? 1 : 0, id]
          );
        }
      }
    } else {
      // Usage unknown: retain conservative reservations in every window; record error/rate-limit flags once
      const minCounterId = `gemini_live:all:minute:${lastRes.minuteKey}`;
      const dayCounterId = `gemini_live:all:day:${primaryDayKey}`;
      for (const id of [minCounterId, dayCounterId]) {
        await db.query(
          `UPDATE provider_usage_counters SET rate_limit_hits = rate_limit_hits + ?, error_count = error_count + ?, updated_at = datetime('now') WHERE id = ?;`,
          [params.rateLimitHit ? 1 : 0, params.errorOccurred ? 1 : 0, id]
        );
      }
    }

    const modelDayId = `gemini_live:${params.modelId}:day:${primaryDayKey}`;
    const totalReserved = params.reservations.reduce((s, r) => s + r.reservedTokens, 0);
    const modelTotal = params.usageKnown ? actualTotal : totalReserved;
    await db.query(
      `INSERT INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens, rate_limit_hits, fallback_count, error_count, updated_at) VALUES (?, 'gemini_live', ?, 'day', ?, 1, ?, ?, ?, ?, 0, ?, datetime('now')) ON CONFLICT(id) DO UPDATE SET request_count = request_count + 1, input_tokens = input_tokens + excluded.input_tokens, output_tokens = output_tokens + excluded.output_tokens, total_tokens = total_tokens + excluded.total_tokens, rate_limit_hits = rate_limit_hits + excluded.rate_limit_hits, error_count = error_count + excluded.error_count, updated_at = datetime('now');`,
      [
        modelDayId,
        params.modelId,
        primaryDayKey,
        params.usageKnown ? params.actualInputTokens : 0,
        params.usageKnown ? params.actualOutputTokens : 0,
        modelTotal,
        params.rateLimitHit ? 1 : 0,
        params.errorOccurred ? 1 : 0,
      ]
    );
  } catch {
    // Ignore when mock DB omits migration 0003 tables
  }
}

export async function recordInferenceTelemetry(
  db: DatabaseQuerier | undefined | null,
  event: TelemetryEventInput
): Promise<void> {
  if (!db) return;
  try {
    await db.query(
      `INSERT INTO inference_telemetry_events (id, provider_id, foundation_model, route, policy_route, routing_reason, fallback_occurred, fallback_reason, deterministic_bypass, latency_ms, ttft_ms, input_tokens, output_tokens, rate_limit_outcome, error_category, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'));`,
      [
        randomUUID(),
        event.providerId,
        event.foundationModel,
        event.route,
        event.policyRoute,
        event.routingReason,
        event.fallbackOccurred ? 1 : 0,
        event.fallbackReason || null,
        event.deterministicBypass ? 1 : 0,
        Math.max(0, Math.round(event.latencyMs)),
        event.ttftMs !== undefined ? Math.round(event.ttftMs) : null,
        event.inputTokens || 0,
        event.outputTokens || 0,
        event.rateLimitOutcome || 'ok',
        event.errorCategory || null,
      ]
    );
  } catch {
    // Telemetry must never crash or block chat requests
  }
}

export async function getInferenceUsageDashboard(
  db: DatabaseQuerier,
  config: ResolvedInferenceConfig
): Promise<{
  dayKey: string;
  groqDayUsage: {
    requests: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    remainingDailyRequests: number;
    remainingDailyTokens: number;
    rateLimitHits: number;
  };
  ollamaDayUsage: {
    requests: number;
    totalTokens: number;
  };
  telemetrySummary: {
    totalRequests: number;
    fallbackCount: number;
    deterministicBypassPct: number;
    meanLatencyMs: number;
  };
  byProvider: Array<{
    provider_id: string;
    foundation_model: string;
    requests: number;
    avg_latency_ms: number;
    fallbacks: number;
    total_tokens: number;
  }>;
}> {
  const { dayKey } = getWindowKeys();
  const marginScale = 0.9;
  const maxDailyReqs = Math.max(1, Math.floor(config.groqLimits.rpd * marginScale));
  const maxDailyTokens = Math.max(100, Math.floor(config.groqLimits.tpd * marginScale));

  try {
    const usageRows = await db.query<{
      provider_id: string;
      model_id: string;
      request_count: number;
      input_tokens: number;
      output_tokens: number;
      total_tokens: number;
      rate_limit_hits: number;
    }>(
      `SELECT provider_id, model_id, request_count, input_tokens, output_tokens, total_tokens, rate_limit_hits FROM provider_usage_counters WHERE window_type = 'day' AND window_key = ?;`,
      [dayKey]
    );

    const groqAll = usageRows.find((r) => r.provider_id === 'groq' && r.model_id === 'all');
    const ollamaReqs = usageRows.filter((r) => r.provider_id === 'ollama').reduce((s, r) => s + r.request_count, 0);
    const ollamaToks = usageRows.filter((r) => r.provider_id === 'ollama').reduce((s, r) => s + r.total_tokens, 0);

    const summaryRows = await db.query<{
      total: number;
      fallbacks: number;
      bypasses: number;
      avg_latency: number;
    }>(
      `SELECT count(*) as total, sum(fallback_occurred) as fallbacks, sum(deterministic_bypass) as bypasses, round(avg(latency_ms), 2) as avg_latency FROM inference_telemetry_events;`
    );
    const s = summaryRows[0];
    const total = s?.total || 0;
    const bypasses = s?.bypasses || 0;

    const byProvider = await db.query<{
      provider_id: string;
      foundation_model: string;
      requests: number;
      avg_latency_ms: number;
      fallbacks: number;
      total_tokens: number;
    }>(
      `SELECT provider_id, foundation_model, count(*) as requests, round(avg(latency_ms), 1) as avg_latency_ms, sum(fallback_occurred) as fallbacks, sum(input_tokens + output_tokens) as total_tokens FROM inference_telemetry_events GROUP BY provider_id, foundation_model ORDER BY requests DESC;`
    );

    return {
      dayKey,
      groqDayUsage: {
        requests: groqAll?.request_count || 0,
        inputTokens: groqAll?.input_tokens || 0,
        outputTokens: groqAll?.output_tokens || 0,
        totalTokens: groqAll?.total_tokens || 0,
        remainingDailyRequests: Math.max(0, maxDailyReqs - (groqAll?.request_count || 0)),
        remainingDailyTokens: Math.max(0, maxDailyTokens - (groqAll?.total_tokens || 0)),
        rateLimitHits: groqAll?.rate_limit_hits || 0,
      },
      ollamaDayUsage: {
        requests: ollamaReqs,
        totalTokens: ollamaToks,
      },
      telemetrySummary: {
        totalRequests: total,
        fallbackCount: s?.fallbacks || 0,
        deterministicBypassPct: total > 0 ? Math.round((bypasses / total) * 1000) / 10 : 0,
        meanLatencyMs: Math.round(s?.avg_latency || 0),
      },
      byProvider,
    };
  } catch {
    return {
      dayKey,
      groqDayUsage: {
        requests: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        remainingDailyRequests: maxDailyReqs,
        remainingDailyTokens: maxDailyTokens,
        rateLimitHits: 0,
      },
      ollamaDayUsage: { requests: 0, totalTokens: 0 },
      telemetrySummary: { totalRequests: 0, fallbackCount: 0, deterministicBypassPct: 0, meanLatencyMs: 0 },
      byProvider: [],
    };
  }
}


export async function hasWorkersAiNeuronSchema(db: DatabaseQuerier | undefined | null): Promise<boolean> {
  if (!db) return false;
  try {
    await db.query('SELECT neurons_used FROM provider_usage_counters LIMIT 1;');
    return true;
  } catch {
    return false;
  }
}

export async function getProviderDayUsage(
  db: DatabaseQuerier, providerId: string
): Promise<{ dayKey: string; requests: number; totalTokens: number; neuronsUsed?: number } | null> {
  const { dayKey } = getWindowKeys(new Date(), providerId);
  try {
    const isWorkersAi = providerId === 'workers_ai';
    const rows = isWorkersAi
      ? await db.query<{ request_count: number; total_tokens: number; neurons_used?: number }>(
          "SELECT request_count, total_tokens, neurons_used FROM provider_usage_counters WHERE provider_id = ? AND model_id = 'all' AND window_type = 'day' AND window_key = ?;",
          [providerId, dayKey]
        )
      : await db.query<{ request_count: number; total_tokens: number }>(
          "SELECT request_count, total_tokens FROM provider_usage_counters WHERE provider_id = ? AND model_id = 'all' AND window_type = 'day' AND window_key = ?;",
          [providerId, dayKey]
        );
    return {
      dayKey,
      requests: rows[0]?.request_count || 0,
      totalTokens: rows[0]?.total_tokens || 0,
      neuronsUsed: isWorkersAi ? ((rows[0] as any)?.neurons_used || 0) : undefined,
    };
  } catch { return null; }
}
