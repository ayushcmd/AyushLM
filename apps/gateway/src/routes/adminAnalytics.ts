import { Hono } from 'hono';
import { requireOwner } from '../middleware/scopes.js';
import type { Env } from '../index.js';

export const adminAnalyticsRouter = new Hono<{ Bindings: Env }>();

adminAnalyticsRouter.use('*', requireOwner());

interface RequestLogSummary {
  total_requests: number;
  success_count: number;
  client_errors: number;
  rate_limited: number;
  server_errors: number;
  avg_latency: number;
}

// GET /v1/admin/analytics
adminAnalyticsRouter.get('/', async (c) => {
  // Aggregate request telemetry
  const summary = await c.env.DB.prepare(`
    SELECT
      count(*) as total_requests,
      sum(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
      sum(CASE WHEN status_code >= 400 AND status_code < 500 AND status_code != 429 THEN 1 ELSE 0 END) as client_errors,
      sum(CASE WHEN status_code = 429 THEN 1 ELSE 0 END) as rate_limited,
      sum(CASE WHEN status_code >= 500 THEN 1 ELSE 0 END) as server_errors,
      round(avg(latency_ms), 2) as avg_latency
    FROM request_logs;
  `).first<RequestLogSummary>();

  // Requests by endpoint
  const endpointStats = await c.env.DB.prepare(`
    SELECT endpoint, count(*) as count, round(avg(latency_ms), 2) as avg_latency
    FROM request_logs
    GROUP BY endpoint
    ORDER BY count DESC
    LIMIT 10;
  `).all<{ endpoint: string; count: number; avg_latency: number }>();

  // Operational entity counts
  const entityCounts = await c.env.DB.prepare(`
    SELECT
      (SELECT count(*) FROM api_keys WHERE is_active = 1) as active_api_keys,
      (SELECT count(*) FROM knowledge_records WHERE status = 'active') as active_knowledge_records,
      (SELECT count(*) FROM knowledge_records WHERE status = 'active' AND visibility = 'public') as public_records,
      (SELECT count(*) FROM knowledge_records WHERE status = 'active' AND visibility = 'private') as private_records,
      (SELECT count(*) FROM knowledge_sources) as knowledge_sources;
  `).first<{
    active_api_keys: number;
    active_knowledge_records: number;
    public_records: number;
    private_records: number;
    knowledge_sources: number;
  }>();

  return c.json({
    telemetry: {
      total_requests: summary?.total_requests || 0,
      success_count: summary?.success_count || 0,
      client_errors: summary?.client_errors || 0,
      rate_limited: summary?.rate_limited || 0,
      server_errors: summary?.server_errors || 0,
      avg_latency_ms: summary?.avg_latency || 0,
    },
    top_endpoints: endpointStats.results || [],
    entities: {
      active_api_keys: entityCounts?.active_api_keys || 0,
      active_knowledge_records: entityCounts?.active_knowledge_records || 0,
      public_records: entityCounts?.public_records || 0,
      private_records: entityCounts?.private_records || 0,
      knowledge_sources: entityCounts?.knowledge_sources || 0,
    },
    timestamp: new Date().toISOString(),
  });
});

// GET /v1/admin/analytics/overview (Frontend Studio Overview summary format)
adminAnalyticsRouter.get('/overview', async (c) => {
  const summary = await c.env.DB.prepare(`
    SELECT
      count(*) as total_requests,
      sum(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
      round(avg(latency_ms), 2) as avg_latency
    FROM request_logs;
  `).first<{ total_requests: number; success_count: number; avg_latency: number }>();

  const daily = await c.env.DB.prepare(`
    SELECT count(*) as requests_24h FROM request_logs WHERE created_at >= datetime('now', '-1 day');
  `).first<{ requests_24h: number }>();

  const total = summary?.total_requests || 0;
  const success = summary?.success_count || 0;
  const successRate = total > 0 ? Math.round((success / total) * 100) : 100;

  return c.json({
    total_requests: total,
    requests_24h: daily?.requests_24h || 0,
    avg_latency_ms: Math.round(summary?.avg_latency || 0),
    success_rate: successRate,
  });
});

// GET /v1/admin/analytics/logs (Recent telemetry events, non-sensitive metadata only)
adminAnalyticsRouter.get('/logs', async (c) => {
  const limit = Math.min(Math.max(parseInt(c.req.query('limit') || '50', 10) || 50, 1), 200);
  const rows = await c.env.DB.prepare(`
    SELECT id, endpoint as path, status_code, latency_ms as duration_ms, created_at
    FROM request_logs
    ORDER BY created_at DESC
    LIMIT ?;
  `).bind(limit).all();

  return c.json({
    logs: rows.results || [],
  });
});
