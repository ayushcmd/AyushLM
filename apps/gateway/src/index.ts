import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { RetrievalEngine } from './retrieval/engine.js';
import { buildRetrievalContext, CANONICAL_ABSTENTION } from './retrieval/context.js';
import { OllamaClient } from './inference/ollama.js';
import type { Visibility } from './types/knowledge.js';

export interface Env {
  DB: D1Database;
  ENVIRONMENT?: string;
  OLLAMA_BASE_URL?: string;
}

const app = new Hono<{ Bindings: Env }>();

app.use('*', cors());

// 1. Health & Status
app.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    project: 'AyushLM Gateway V1.0',
    timestamp: new Date().toISOString(),
  });
});

// 2. Knowledge Retrieval Endpoint (Deterministic Data-Only)
app.get('/api/v1/knowledge', async (c) => {
  const query = c.req.query('query') || '';
  const category = c.req.query('category');
  const limitParam = c.req.query('limit');
  const limit = limitParam ? parseInt(limitParam, 10) : 3;

  if (!query) {
    return c.json({ error: 'Missing required "query" parameter' }, 400);
  }

  // D1 Database adapter for RetrievalEngine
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

// 3. Grounded Chat Endpoint
app.post('/api/v1/chat', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const query = body.query || body.message || '';

  if (!query) {
    return c.json({ error: 'Missing "query" in request body' }, 400);
  }

  const startTime = Date.now();

  // D1 Database adapter
  const dbAdapter = {
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const stmt = c.env.DB.prepare(sql);
      const res = await (params.length > 0 ? stmt.bind(...params).all<T>() : stmt.all<T>());
      return res.results || [];
    },
  };

  const engine = new RetrievalEngine(dbAdapter);
  const retrievalResults = await engine.retrieve({
    query,
    visibility: ['public'] as Visibility[],
    limit: 3,
  });

  const contextPayload = buildRetrievalContext(query, retrievalResults);

  // Deterministic Abstention Fast-Path (0 latency, 0 hallucination)
  if (contextPayload.shouldAbstain) {
    return c.json({
      answer: CANONICAL_ABSTENTION,
      abstained: true,
      reason: contextPayload.abstentionReason,
      sources: [],
      latency_ms: Date.now() - startTime,
    });
  }

  // Ingest into Ollama
  const ollama = new OllamaClient({
    baseUrl: c.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    defaultModel: 'ayushlm-v1',
  });

  const systemPrompt = `
You are AyushLM, the personal AI assistant and digital representative for Ayush Raj.
Your primary mission is to provide accurate, honest, and helpful responses about Ayush Raj based exclusively on verified knowledge.
${contextPayload.contextString}
Answer concisely, professionally, and politely. Never contradict the verified knowledge context.
`.trim();

  try {
    const response = await ollama.chat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: query },
    ]);

    const answer = response.message.content.trim();

    return c.json({
      answer,
      abstained: false,
      sources: contextPayload.results.map(r => ({
        id: r.record.id,
        heading: r.record.heading_path,
        title: r.record.title,
      })),
      latency_ms: Date.now() - startTime,
    });
  } catch (err: any) {
    // If Ollama is offline or unavailable, fallback gracefully
    if (contextPayload.results.length > 0) {
      return c.json({
        answer: `Direct Grounded Context: ${contextPayload.results[0].record.content}`,
        abstained: false,
        sources: [contextPayload.results[0].record.id],
        latency_ms: Date.now() - startTime,
      });
    }

    return c.json({
      answer: CANONICAL_ABSTENTION,
      abstained: true,
      error: err.message,
      latency_ms: Date.now() - startTime,
    });
  }
});

export default app;
