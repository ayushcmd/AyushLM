# 11 — Cloud Deployment & Edge Infrastructure Architecture

## 1. Live Free-Tier Production Topology (Phase 6 Revised)

AyushLM V1.0 deploys 100% on **Cloudflare Free Tier** + **Groq Cloud Free Tier** (`$0.00/month` target, zero GCP billing required — see [ADR-024](./decisions/024-deferred-self-hosted-inference-and-qwen-discontinuation.md) and [35-cloudflare-pages-workers-d1-deployment.md](./35-cloudflare-pages-workers-d1-deployment.md)):

```mermaid
flowchart TD
    User["Public Internet / Browser / Mobile"]

    subgraph Cloudflare["Cloudflare Global Edge (Free Tier)"]
        Pages["Cloudflare Pages: ayushlm.pages.dev\nReact SPA + functions/api/[[path]].ts"]
        Worker["Cloudflare Worker: ayushlm-api\nHono API Gateway (Service Binding: AYUSHLM_API)"]
        D1[("Cloudflare D1: ayushlm-production\nAPAC SQLite")]
    end

    subgraph ExternalAI["External Generative AI (Free Tier)"]
        Groq["Groq Cloud API\nopenai/gpt-oss-20b / 120b\n(General + Approved Public Excerpts Only)"]
    end

    User -->|HTTPS| Pages
    User -->|Bearer API Calls| Worker
    Pages -->|Same-Origin /api/* -> Service Binding| Worker
    Worker <-->|Prepared SQL| D1
    Worker -->|Filtered HTTPS SSE| Groq
```

---

## 2. Discontinued V1.0 Self-Hosted Container Option
- Earlier Phase 0–4 designs contemplated `llama.cpp` + `qwen3:0.6b` GGUF inside Google Cloud Run (`min_instances = 0`). Because GCP required upfront payment verification, Cloud Run and Docker container deployment were formally discontinued for V1.0 (`ADR-024`) while preserving historical documentation and code safely.

---

## 3. Active Production Deployment Commands
- **Worker API Gateway:** `npx wrangler deploy --env production --config apps/gateway/wrangler.toml` (`https://ayushlm-api.ayushcmd08.workers.dev`)
- **Database Migrations:** `npx wrangler d1 migrations apply ayushlm-production --remote --env production --config apps/gateway/wrangler.toml`
- **Knowledge Sync:** `npm run knowledge:ingest --workspace=apps/gateway -- --remote`
- **Frontend & Pages Proxy:** `npm run build --workspace=apps/web` followed by `npx wrangler pages deploy apps/web/dist --project-name ayushlm --branch main` (`https://ayushlm.pages.dev`)
- **Frontend App:** Built via `npm run build` in `apps/web` and deployed to Cloudflare Pages.
- **Custom Domains & SSL:** Handled automatically by Cloudflare with zero certificate renewal overhead.

---

## 4. Cold-Start Characterization & Mitigation
- **Cloud Run Cold Start:** ~8 to 14 seconds when waking from 0 instances (pulling container layers, loading GGUF into memory).
- **Gateway Handling:** Gateway sets an HTTP client timeout of 30 seconds for cold starts, and the frontend displays a clear "Waking up model..." status during initial request of the day.
- **Warm Latency:** ~300ms to 900ms per completion once initialized.
- **Phase 5B Multi-Provider Secrets Note:** In remote Cloudflare Workers deployment (`wrangler deploy`), configure `GROQ_API_KEY` solely via encrypted `wrangler secret put GROQ_API_KEY` (never in `wrangler.toml` or public bundle vars). Workers can combine Cloudflare D1 + free-tier Groq remote text generation alongside Phase 6 Cloud Run `llama.cpp` private inference seamlessly.
