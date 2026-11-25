# 34 — Phase 6 Revised Production Architecture (Groq-Only + Cloudflare Free Tier)

> **Date:** 2026-11-25  
> **Phase:** Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure  

---

## 1. Architectural Shift Overview

Prior to Phase 6, AyushLM planned to pair Cloudflare edge hosting with self-hosted `qwen3:0.6b` (`llama.cpp` inside Docker) running scale-to-zero on Google Cloud Run. Because Google Cloud required upfront billing verification and contradicted AyushLM V1.0's strict `$0/month` free-tier rule, Phase 6 establishes the final **V1.0 Production Architecture**:

```mermaid
flowchart LR
    Browser["Browser / Mobile (HTTPS)"] --> Pages["Cloudflare Pages: ayushlm.pages.dev (Static SPA + graphite-glass UI)"]
    Pages -->|"Same-Origin /api/*"| ProxyFn["Pages Function: functions/api/[[path]].ts"]
    ProxyFn -->|"Service Binding: AYUSHLM_API"| Worker["Cloudflare Worker: ayushlm-api (Hono Edge Gateway)"]
    DevAPI["External API Key Clients"] -->|"HTTPS Bearer aylm_..."| Worker
    Worker -->|"SQL + Indexes + Telemetry"| D1[("Cloudflare D1: ayushlm-production (APAC SQLite)")]
    Worker -->|"Route D Public RAG & Route F General"| Groq["Groq Cloud API (openai/gpt-oss-20b / 120b)"]
    Worker -->|"Route A / B / E & Private Summaries"| Deterministic["Deterministic Fast-Path & D1 Extractors ($0 Token Cost)"]
```

## 2. Active vs. Retired Components (V1.0)

- **Active Frontend:** `apps/web` deployed to `https://ayushlm.pages.dev`, issuing first-party API/cookie requests via `/api/*`.
- **Active API Gateway:** `apps/gateway` deployed as `ayushlm-api` (`https://ayushlm-api.ayushcmd08.workers.dev`) using `nodejs_compat`.
- **Active Database:** Remote Cloudflare D1 `ayushlm-production` (`a6242e92-afa1-4255-9e71-4b3f56e404c5`, APAC).
- **Active AI Provider:** Groq Cloud Free Tier (`openai/gpt-oss-20b` default; `openai/gpt-oss-120b` complex reasoning & single-hop fallback).
- **Discontinued for V1.0:** Active Qwen3 / Ollama inference (`OLLAMA_ENABLED=false`, `ollama_enabled=0`), Google Cloud Run, Docker inference builds, and Artifact Registry. Historical code/benchmarks remain preserved.
