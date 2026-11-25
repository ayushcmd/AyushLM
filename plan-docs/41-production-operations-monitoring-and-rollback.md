# 41 — Production Operations, Monitoring & Rollback Runbook

> **Date:** 2026-11-25  

---

## 1. Daily Health & Observability Checks

- **Frontend + Proxy Liveness:** `GET https://ayushlm.pages.dev/api/health` -> expects `200 {"status":"healthy"}`.
- **Active Models Audit:** `GET https://ayushlm.pages.dev/api/v1/models` -> confirms `active_provider: "groq"`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`.
- **Quota & Telemetry Audit:** Log into Studio (`/studio/system` & `/studio/analytics`) to inspect `groqDayUsage`, `deterministicBypassPct`, fallback rates, and mean latency.
- **Cloudflare CLI Telemetry:** `npx wrangler tail --env production --config apps/gateway/wrangler.toml` for live edge exception streaming.

## 2. Common Operational Tasks

- **Re-sync Updated Knowledge Markdown:**
  `npm run knowledge:ingest --workspace=apps/gateway -- --dry-run --remote` -> inspect diff -> `npm run knowledge:ingest --workspace=apps/gateway -- --remote`.
- **Rotate `GROQ_API_KEY` Without Downtime:**
  `npx wrangler secret put GROQ_API_KEY --env production --config apps/gateway/wrangler.toml`
- **Emergency Pause External RAG:**
  Toggle *"Allow Public Knowledge Excerpts on Groq"* OFF inside Studio (`/studio/system`), immediately reverting public portfolio synthesis to deterministic D1 responses without redeploying code.

## 3. Rollback Playbook

- **Worker Rollback:** `npx wrangler rollback --env production --config apps/gateway/wrangler.toml` (or deploy prior git commit SHA).
- **Pages Rollback:** Cloudflare Dashboard -> Pages `ayushlm` -> Deployments -> **Rollback to this deployment** (instant immutable CDN pointer swap).
- **Database Safety:** Migrations `0001`–`0004` are additive (`ALTER TABLE`, `CREATE TABLE IF NOT EXISTS`, `INSERT OR IGNORE`), preserving existing data across rollbacks.
