# 44 — Multi-Site Integration Architecture & Reusable Component Strategy

> **Date:** 2026-11-25  
> **Status:** APPROVED & IMPLEMENTED  
> **Milestone:** Phase 7 Multi-Site Integration  
> **Target:** Ayush Raj's Portfolio, Academic Blog, and External Partner Websites  

---

## 1. Context & Architectural Problem

Ayush Raj maintains multiple digital properties: personal portfolio, academic research showcases, GitHub project repositories, and technical writing blogs. 

The naive integration approach would be to copy knowledge snippets or deploy separate chatbots for each website. This creates fatal engineering defects:
- Fragmented knowledge bases that desynchronize over time.
- High operational maintenance costs.
- Leaked API keys or duplicate third-party provider accounts.

---

## 2. Centralized Platform Model

AyushLM V1.0 solves this via a **Centralized Personal Intelligence Service**:

```text
  [Ayush Raj's Portfolio]     [Research Blog]     [CLI / Developer Tools]
             │                       │                       │
             └───────────────────────┼───────────────────────┘
                                     │
                 HTTPS (Scoped Bearer API Keys)
                                     ▼
        Cloudflare Workers Centralized Gateway (ayushlm-api)
                                     │
           ┌─────────────────────────┴─────────────────────────┐
           ▼                                                   ▼
  Personal Knowledge Engine                             Groq Cloud
  (Cloudflare D1: 99 records)                           GPT-OSS (20B / 120B)
  Deterministic SQL & RAG                               Generative Reasoning
```

### Architectural Principles:
1. **Single Source of Truth:** All applications query the same centralized D1 database. An approved update to `ayush_datasets/identity.md` becomes instantly available to all integrated sites without redeploying external applications or retraining models.
2. **Independent Machine Attribution:** Each external website is issued its own named API key with granular scopes (e.g., `public:read`).
3. **Provider Shielding:** External applications depend exclusively on the OpenAI-compatible AyushLM API contract (`ayushlm-v1`). If the internal generative provider is adjusted in future versions, external integrations remain completely untouched.
4. **Zero Client-Side Secret Exposure:** Client-side browser applications never store or transmit secret API keys.

---

## 3. Supported Integration Patterns

### Pattern A: Full-Stack / Server-Rendered Websites (Next.js, Express, Remix)
- The visitor's browser talks to the application's backend route (`POST /api/chat`).
- The backend injects `process.env.AYUSHLM_API_KEY` and proxies to `https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions`.
- Real-time Server-Sent Events (SSE) stream back to the browser widget.
- Reference implementation: `integrations/examples/nodejs/server-proxy.ts`.

### Pattern B: Static Websites & Jamstack (Hugo, Astro, Jekyll, Pages)
- Static HTML cannot hold secrets. The site deploys a minimal, serverless edge function (e.g. Cloudflare Worker or Netlify Function) acting as the authenticated proxy.
- Reference implementation: `integrations/examples/serverless-proxy/worker.ts`.

### Pattern C: Reusable Reference Chat Widget
- Minimal, accessible, zero-dependency embeddable script (`integrations/widget/ayushlm-widget.js`).
- Provides floating launcher button, responsive slide-out drawer, suggested question chips, real-time token streaming, and automatic error handling.

---

## 4. Current External Integration Status

- **Reference Widget & Examples:** Completed, tested, and stored in `integrations/`.
- **Target External Repositories:** Pending owner selection. As specified in Phase 7 constraints, actual deployment to Ayush Raj's live portfolio repository will proceed once the owner provides target repository authorization.
