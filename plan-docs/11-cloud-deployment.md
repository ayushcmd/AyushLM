# 11 — Cloud Deployment & Container Architecture

## 1. Cloud Architecture Overview

AyushLM achieves a zero-maintenance, scale-to-zero serverless deployment split between Cloudflare and Google Cloud Platform (GCP):

```mermaid
flowchart TD
    User["Public Internet / Browser"]
    
    subgraph Cloudflare["Cloudflare Edge Network"]
        Pages["Cloudflare Pages (React Web App)"]
        Worker["Cloudflare Worker (Hono API Gateway)"]
        D1[("Cloudflare D1 Database (Global SQLite)")]
    end

    subgraph GCP["Google Cloud Platform (GCP)"]
        Artifacts["Artifact Registry (Docker Image)"]
        CloudRun["Google Cloud Run (llama.cpp C++ Server)\nQuantized Qwen3 0.6B GGUF\nScale: 0 to 1 Instance"]
    end

    User -->|HTTPS| Pages
    User -->|API Requests| Worker
    Pages -->|API Calls| Worker
    Worker <-->|Prepared SQL| D1
    Worker -->|Authenticated HTTPS| CloudRun
    Artifacts -->|Deploy Image| CloudRun
```

---

## 2. Google Cloud Run Inference Configuration
- **Model Format:** Quantized GGUF (`qwen3-0.6b-q4_k_m.gguf`) bundled into a lightweight Alpine Linux Docker container running `llama.cpp` server.
- **CPU Allocation:** 1 vCPU (CPU only, no expensive GPU required).
- **Memory Allocation:** 2.0 GiB RAM.
- **Minimum Instances:** `0` (Mandatory scale-to-zero when idle).
- **Maximum Instances:** `1` (Prevents runaway concurrency and unexpected billing).
- **Concurrency:** `1` (Single active request per CPU instance for deterministic latency).
- **Authentication:** Service-to-service IAM authentication or secret shared bearer token between Cloudflare Worker and Cloud Run.

---

## 3. Cloudflare Deployment
- **API Gateway:** Deployed via `wrangler deploy` in `apps/gateway`.
- **Database:** Migrations applied via `wrangler d1 migrations apply ayushlm-db --remote`.
- **Frontend App:** Built via `npm run build` in `apps/web` and deployed to Cloudflare Pages.
- **Custom Domains & SSL:** Handled automatically by Cloudflare with zero certificate renewal overhead.

---

## 4. Cold-Start Characterization & Mitigation
- **Cloud Run Cold Start:** ~8 to 14 seconds when waking from 0 instances (pulling container layers, loading GGUF into memory).
- **Gateway Handling:** Gateway sets an HTTP client timeout of 30 seconds for cold starts, and the frontend displays a clear "Waking up model..." status during initial request of the day.
- **Warm Latency:** ~300ms to 900ms per completion once initialized.
- **Phase 5B Multi-Provider Secrets Note:** In remote Cloudflare Workers deployment (`wrangler deploy`), configure `GROQ_API_KEY` solely via encrypted `wrangler secret put GROQ_API_KEY` (never in `wrangler.toml` or public bundle vars). Workers can combine Cloudflare D1 + free-tier Groq remote text generation alongside Phase 6 Cloud Run `llama.cpp` private inference seamlessly.
