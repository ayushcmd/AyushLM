import type { InferenceEnvBindings } from './config/inferenceConfig.js';
import type { VoiceEnvBindings } from './config/voiceConfig.js';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { authMiddleware } from './middleware/auth.js';
import { rateLimitMiddleware } from './middleware/rateLimit.js';
import { telemetryMiddleware } from './middleware/telemetry.js';
import { csrfProtectionMiddleware } from './middleware/csrf.js';
import { authRouter } from './routes/auth.js';
import { chatRouter } from './routes/chat.js';
import { adminKeysRouter } from './routes/adminKeys.js';
import { adminKnowledgeRouter } from './routes/adminKnowledge.js';
import { adminAnalyticsRouter } from './routes/adminAnalytics.js';
import { adminInferenceRouter } from './routes/adminInference.js';
import { voiceRouter } from './routes/voice.js';
import { RetrievalEngine } from './retrieval/engine.js';
import type { Visibility } from './types/knowledge.js';

export interface Env extends InferenceEnvBindings, VoiceEnvBindings {
  DB: D1Database;
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  OLLAMA_ENABLED?: string;
  OLLAMA_BASE_URL?: string;
  OLLAMA_MODEL?: string;
  OWNER_PASSWORD_HASH?: string;
  OWNER_PASSWORD_SALT?: string;
  GROQ_API_KEY?: string;
  GROQ_ENABLED?: string;
  GROQ_MODEL?: string;
  GROQ_ADVANCED_MODEL?: string;
  GROQ_ALLOW_PRIVATE_DATA?: string;
  GROQ_ALLOW_PUBLIC_KNOWLEDGE?: string;
  INFERENCE_ROUTING?: string;
  INFERENCE_FALLBACK?: string;
  GROQ_RPM_LIMIT?: string;
  GROQ_RPD_LIMIT?: string;
  GROQ_TPM_LIMIT?: string;
  GROQ_TPD_LIMIT?: string;
}

const app = new Hono<{ Bindings: Env }>();

function resolveAllowedCorsOrigin(origin: string | undefined, env: Env): string | null {
  if (!origin) return null;
  const isProd = env.ENVIRONMENT === 'production';
  const configuredOrigins = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const defaultProdOrigins = ['https://ayushlm.pages.dev'];
  const devOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:8787', 'http://127.0.0.1:8787'];
  const allowed = new Set<string>(
    isProd ? [...defaultProdOrigins, ...configuredOrigins] : [...devOrigins, ...defaultProdOrigins, ...configuredOrigins]
  );

  if (allowed.has(origin)) return origin;

  // Support Cloudflare Pages preview deployments (https://<hash>.ayushlm.pages.dev) safely
  if (/^https:\/\/[a-z0-9-]+\.ayushlm\.pages\.dev$/i.test(origin)) {
    return origin;
  }

  return isProd ? null : origin;
}

// 1. CORS Middleware (Hardened production allowlist + credentialed Studio + same-origin proxy support)
app.use(
  '*',
  cors({
    origin: (origin, c) => resolveAllowedCorsOrigin(origin, c.env) || undefined,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    credentials: true,
  })
);

// 2. Telemetry Middleware (Audit trail for latency and status codes)
app.use('*', telemetryMiddleware);

// 3. Authentication Middleware (Identifies Owner, API Key, or Public Visitor)
app.use('*', authMiddleware);

// 4. CSRF Middleware on Cookie-Authenticated Mutations
app.use('/v1/admin/*', csrfProtectionMiddleware);
app.use('/auth/logout', csrfProtectionMiddleware);

// 5. Rate Limiting Middleware (Atomic sliding window enforcement)
app.use('*', rateLimitMiddleware);

// Health check endpoint
app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    project: 'AyushLM Gateway V2.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Mount Routes
app.route('/auth', authRouter);
app.route('/v1', chatRouter);
app.route('/v1/voice', voiceRouter);
app.route('/v1/public/voice', voiceRouter);
app.route('/v1/admin/api-keys', adminKeysRouter);
app.route('/v1/admin/knowledge', adminKnowledgeRouter);
app.route('/v1/admin/analytics', adminAnalyticsRouter);
app.route('/v1/admin/inference', adminInferenceRouter);

// Backward Compatibility Endpoint: GET /api/v1/knowledge
app.get('/api/v1/knowledge', async (c) => {
  const query = c.req.query('query') || '';
  const category = c.req.query('category');
  const limitParam = c.req.query('limit');
  const limit = limitParam ? parseInt(limitParam, 10) : 3;

  if (!query) {
    return c.json({ error: 'Missing required "query" parameter' }, 400);
  }

  const dbAdapter = {
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const stmt = c.env.DB.prepare(sql);
      const res = await (params.length > 0 ? stmt.bind(...params).all<T>() : stmt.all<T>());
      return res.results || [];
    },
  };

  const engine = new RetrievalEngine(dbAdapter);
  const results = await engine.retrieve({
    query,
    category,
    visibility: ['public'] as Visibility[],
    limit,
  });

  return c.json({
    query,
    count: results.length,
    results: results.map(r => ({
      id: r.record.id,
      heading_path: r.record.heading_path,
      title: r.record.title,
      content: r.record.content,
      category: r.record.category,
      score: r.score,
      reasons: r.match_reasons,
    })),
  });
});

export default app;
