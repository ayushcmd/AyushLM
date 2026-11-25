# 38 — Production Verification, Benchmarks & Live Browser E2E Report

> **Date:** 2026-11-25  
> **Production URLs:** `https://ayushlm.pages.dev` &bull; `https://ayushlm-api.ayushcmd08.workers.dev`  

---

## 1. Automated Verification Suites

| Suite | Scope | Result |
| :--- | :--- | :---: |
| **Gateway TypeScript (`tsc --noEmit`)** | Strict edge runtime types | **0 errors** |
| **Gateway Vitest (`apps/gateway/tests/`)** | 12 test files (includes `phase6_cloudflare.test.ts`) | **53 / 53 passed** |
| **Web TypeScript + Vite Build (`apps/web/`)** | Frontend SPA + `functions/api/[[path]].ts` | **0 errors** (`367.01 kB` JS / `101.12 kB` gzip) |
| **Web Vitest (`apps/web/tests/`)** | 5 test files (includes `phase6_proxy_ui.test.tsx`) | **15 / 15 passed** |
| **Python Unit Tests (`tests/`)** | Local inference & evaluation harnesses | **15 / 15 passed** |
| **Total Unit & Integration Suite** | Cross-stack regression verification | **83 / 83 passed (100%)** |

---

## 2. Live Production API, Security & Benchmark Measurements

| Check / Flow | Endpoint / Tool | Measured Result |
| :--- | :--- | :--- |
| **Edge Gateway Health & Models** | `GET /api/health`, `/api/v1/models` | HTTP `200`, `active_provider: "groq"`, `openai/gpt-oss-20b` & `120b` (`0` Qwen active) |
| **Same-Origin Proxy Allowlist** | `GET /api/secret/probe` | Blocked HTTP `404` (`proxy_route_not_allowed`) |
| **Workers Free CPU & PBKDF2 Login** | `POST /api/auth/login` (`100k` PBKDF2-SHA512) | HTTP `200`, `Set-Cookie: HttpOnly; Secure; SameSite=Lax` (`789–832 ms` RTT, zero Error 1102) |
| **Authorization Guards** | Unauth & `public:read` API key -> `/v1/admin/*` | Strictly rejected (`401` on admin routes) |
| **Deterministic Fast Path (Route B)** | `POST /api/v1/chat/completions` (education query) | HTTP `200`, `750 ms` end-to-end RTT, returns IIT Patna CSDA (`$0` tokens) |
| **Same-Origin Pages SSE Streaming** | `POST /api/v1/chat/completions` (`stream: true`) | HTTP `200`, `text/event-stream`, `[DONE]` verified (`2,543 ms` total RTT) |
| **Developer API Bearer + Groq RAG** | `POST ayushlm-api.../v1/chat/completions` (`aylm_...`) | HTTP `200`, `provider: "groq"`, `openai/gpt-oss-20b`, temporary key revoked & deleted |
| **Private Knowledge Canary Isolation** | Synthetic `visibility='private'` record probe | Public blocked (`0` leak); Owner synthesis stayed `provider: "deterministic"` + **Privacy Boundary Notice**; canary deleted |
| **Live Production `evaluate_phase5b.py`** | `https://ayushlm.pages.dev/api` (`phase6_prod_eval_report.json`) | **18 / 18 (100.0%)**, Mean `1,892.4 ms`, Median `1,996.8 ms` (`Suite B 5/5`, `C 3/3`, `D 3/3`, `G 2/2`, `E 4/4`, Admin `401`) |
| **Local Groq-Only Offline Check (`:8787`)** | `phase6_local_groq_eval_report.json` (`OLLAMA_ENABLED=false`) | **18 / 18 (100.0%)**, Median `661.9 ms`, `429 Retry-After` verified cleanly |

*Note: Historical Phase 1–5 baselines (`21/30` Suite A grounded, `6/30` base Qwen3, `60/60` Phase 5 Suite B, `16/16` Suite C, `24/24` Suite D, `7/7` Suite E) remain preserved verbatim in git.*

---

## 3. Live Chromium Production Browser E2E (`https://ayushlm.pages.dev`)

Verified across desktop (`1280x800`) and mobile (`390x844`) viewports with **0 console runtime errors** and **0 failed HTTP requests** (`phase6-prod-*.png` archived in `plan-docs/screenshots/`):
- **Public Chat & Grounded Citations:** Identity (`0.46 s`), IIT Patna CSDA (`0.97 s` TTFT, expanded `[1] Education`), and streamed Groq library-desk analogy (`1.15 s` TTFT, `1.52 s` total) rendered cleanly.
- **Settings & Theme Toggle:** Light/dark toggling cleanly verified; Settings displayed `Model: ayushlm-v1 (Groq GPT-OSS 20B / 120B)` and `Database: Cloudflare D1 + Workers Edge Gateway`.
- **Owner Login & Studio Tabs:** Invalid password rejected (`401`); valid login established first-party cookie session (`200`); `/studio`, `/studio/knowledge`, `/studio/api-keys`, `/studio/playground` (snippets targeting `https://ayushlm.pages.dev/api/v1/chat/completions`), `/studio/system` (`Cloud Inference Specification`, `Cloudflare Pages + Workers Free`, `Private Data: Never External`), and `Log out` (`200`) all verified cleanly.
- **Mobile Viewport (`390x844`):** Zero horizontal overflow; drawer toggle and chat composer fit crisply (`phase6-prod-mobile-chat.png`).
