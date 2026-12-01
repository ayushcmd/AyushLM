import { Hono } from 'hono';
import { createHash, randomUUID } from 'node:crypto';
import type { Env } from '../index.js';
import { resolveVoiceConfig } from '../config/voiceConfig.js';
import { reserveProviderQuota } from '../inference/usage.js';
import {
  acquireSharedVoiceLease,
  releaseSharedVoiceLease,
} from '../voice/concurrency.js';
import {
  recordVoiceErrorCategory,
  startGeminiLiveRelay,
} from '../voice/sessionManager.js';

export const voiceRouter = new Hono<{ Bindings: Env }>();

export const VOICE_DISCLOSURE_TEXT =
  'AyushLM Live uses Google Gemini Free Tier to process your voice and relevant public knowledge. Under Google Free Tier terms, submitted audio and context may be used by Google to improve its products. Please avoid sharing sensitive or private information.';

function getVisitorKey(c: any): string {
  if (c.req?.path?.startsWith('/v1/public/')) {
    const rawIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1';
    const digest = createHash('sha256').update(rawIp, 'utf8').digest('hex').slice(0, 16);
    return `ip:${digest}`;
  }
  const auth = c.get('authContext');
  if (auth?.type === 'owner') return `owner:${auth.id}`;
  if (auth?.type === 'apikey') return `key:${auth.id}`;
  const rawIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1';
  const digest = createHash('sha256').update(rawIp, 'utf8').digest('hex').slice(0, 16);
  return `ip:${digest}`;
}

function isOriginAllowedForVoice(origin: string | undefined, env: Env): boolean {
  if (!origin) return env.ENVIRONMENT !== 'production';
  const isProd = env.ENVIRONMENT === 'production';
  const configured = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowed = new Set<string>(
    isProd
      ? ['https://ayushlm.pages.dev', ...configured]
      : [
          'http://localhost:5173',
          'http://127.0.0.1:5173',
          'http://localhost:8787',
          'http://127.0.0.1:8787',
          'https://ayushlm.pages.dev',
          ...configured,
        ]
  );
  if (allowed.has(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.ayushlm\.pages\.dev$/i.test(origin)) return true;
  return !isProd;
}

function createDbAdapter(db?: D1Database) {
  if (!db) return null;
  return {
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const stmt = db.prepare(sql);
      const res = await (params.length > 0 ? stmt.bind(...params).all<T>() : stmt.all<T>());
      return res.results || [];
    },
  };
}

// GET /v1/voice/status — Public readiness & disclosure metadata (never exposes secrets)
voiceRouter.get('/status', (c) => {
  const voice = resolveVoiceConfig(c.env);
  return c.json({
    enabled: voice.enabled,
    provider: voice.provider,
    model: voice.model,
    live_free_tier_verified: voice.liveFreeTierVerified,
    eligible: voice.eligible,
    eligibility_reason: voice.eligibilityReason,
    public_knowledge_allowed: voice.allowPublicKnowledge,
    knowledge_only: voice.knowledgeOnly,
    max_session_seconds: voice.maxSessionSeconds,
    idle_timeout_seconds: voice.idleTimeoutSeconds,
    max_concurrent_per_visitor: voice.maxConcurrentPerVisitor,
    max_concurrent_global: voice.maxConcurrentGlobal,
    disclosure: VOICE_DISCLOSURE_TEXT,
  });
});

// GET /v1/voice/ws — Server-mediated WebSocket session to Gemini Live
voiceRouter.get('/ws', async (c) => {
  const voice = resolveVoiceConfig(c.env);
  if (!voice.enabled) {
    return c.json(
      {
        error: {
          code: 'voice_disabled',
          message: 'AyushLM Live voice is currently disabled.',
          reason: voice.eligibilityReason,
        },
      },
      503
    );
  }

  const origin = c.req.header('origin');
  if (!isOriginAllowedForVoice(origin, c.env)) {
    recordVoiceErrorCategory('origin_rejected');
    return c.json(
      {
        error: {
          code: 'origin_forbidden',
          message: 'Origin is not authorized for live voice sessions.',
        },
      },
      403
    );
  }

  const upgradeHeader = c.req.header('upgrade');
  if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
    return c.json(
      {
        error: {
          code: 'websocket_required',
          message: 'Expected WebSocket upgrade request.',
        },
      },
      426
    );
  }

  const dbAdapter = createDbAdapter(c.env.DB);
  const visitorKey = getVisitorKey(c);
  const sessionId = randomUUID();

  // 1. Atomic shared concurrency enforcement (global + per-visitor, fail-closed if D1 unavailable)
  const lease = await acquireSharedVoiceLease(dbAdapter, {
    visitorKey,
    sessionId,
  });

  if (!lease.acquired) {
    recordVoiceErrorCategory(lease.reason || 'concurrent_session_limit');
    const isStoreUnavailable = lease.reason === 'shared_concurrency_store_unavailable';
    return c.json(
      {
        error: {
          code: lease.reason || 'concurrent_session_limit',
          message: isStoreUnavailable
            ? 'Voice session coordination is temporarily unavailable.'
            : 'An active voice session is already running. Please try again shortly.',
        },
      },
      isStoreUnavailable ? 503 : 429
    );
  }

  // 2. Atomic D1 quota reservation (fail-closed if D1 unavailable or ceilings reached)
  const quota = await reserveProviderQuota(dbAdapter, {
    providerId: 'gemini_live',
    modelId: voice.model,
    estimatedInputTokens: 1500,
    estimatedOutputTokens: 500,
    limits: voice.limits,
  });

  if (!quota.allowed) {
    await releaseSharedVoiceLease(dbAdapter, { visitorKey, sessionId });
    recordVoiceErrorCategory(quota.reason || 'voice_quota_exhausted');
    return c.json(
      {
        error: {
          code: 'voice_quota_exhausted',
          message: quota.reason || 'Daily or per-minute voice quota limit reached.',
        },
      },
      429
    );
  }

  let pair: any;
  try {
    pair = new (globalThis as any).WebSocketPair();
  } catch {
    await releaseSharedVoiceLease(dbAdapter, { visitorKey, sessionId });
    recordVoiceErrorCategory('websocket_pair_unavailable');
    return c.json(
      {
        error: {
          code: 'websocket_unavailable',
          message: 'WebSocket upgrade is unavailable in this runtime.',
        },
      },
      500
    );
  }

  const client = pair[0];
  const server = pair[1];
  server.accept();

  startGeminiLiveRelay({
    sessionId,
    visitorKey,
    clientSocket: server,
    config: voice,
    db: dbAdapter,
    quotaWindow: { minuteKey: quota.minuteKey, dayKey: quota.dayKey },
    waitUntil: (promise) => {
      try {
        c.executionCtx?.waitUntil?.(promise);
      } catch {
        // Ignore when ExecutionContext is absent in unit tests
      }
    },
  });

  return new Response(null, {
    status: 101,
    webSocket: client,
  } as ResponseInit & { webSocket: WebSocket });
});
