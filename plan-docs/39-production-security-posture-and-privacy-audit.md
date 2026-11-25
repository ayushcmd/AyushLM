# 39 — Production Security Posture & Privacy Audit

> **Date:** 2026-11-25  
> **Scope:** Cloudflare Edge Production (`ayushlm.pages.dev` & `ayushlm-api.ayushcmd08.workers.dev`)  

---

## 1. Security Controls Verified Live

1. **Zero Secret Leakage:**
   - Git tracking (`git ls-files`) excludes `.dev.vars`, `ayush_datasets/`, and `.sqlite` states cleanly.
   - `GET /api/v1/admin/inference` returns `groq_key_status: "configured"` and zero API key prefixes/tokens.
   - `GET /api/v1/admin/api-keys` masks hashes (`aylm_...`) and stores only SHA-256 hashes in D1.
2. **Authentication & Cookie Hardening:**
   - `POST /api/auth/login` uses salted `100,000`-iteration PBKDF2-SHA-512 with timing-safe verification (`789–832 ms` RTT on Workers Free without CPU overrun).
   - `Set-Cookie` enforces `HttpOnly; Secure; SameSite=Lax` over HTTPS first-party `/api/auth/login`.
   - Failed logins trigger `rate_limit_events` lockouts cleanly (`HTTP 429`).
3. **Same-Origin Proxy & CSRF Defense:**
   - `functions/api/[[path]].ts` enforces strict path prefix allowlist (`/health`, `/auth/*`, `/v1/*`), rejecting `/api/secret/probe` with HTTP `404`.
   - `X-Forwarded-Host` continuity passes `csrfProtectionMiddleware` cleanly when `Origin === https://ayushlm.pages.dev`, while untrusted cross-site Origins are rejected by CORS (`Access-Control-Allow-Origin` omitted on `ayushlm-api`).
4. **Private Knowledge Isolation on Groq-Only Architecture:**
   - Verified via live synthetic canary record (`CANARY_PRIVATE_7741_ZERO_EXTERNAL`): public queries never retrieve private rows, and authenticated owner queries hitting private rows execute `provider: 'deterministic'` returning D1 summaries + **Privacy Boundary Notice** with zero Groq network requests.
   - HTTP `PUT /v1/admin/inference/settings` attempts with `allow_private_external: true` are rejected with HTTP `403 privacy_boundary_locked`.
5. **Authorization Scope Enforcement:**
   - Unauthenticated `GET /api/v1/admin/inference` -> `401`.
   - Public-scoped API key (`public:read`) hitting `/v1/admin/*` -> `401`.
   - Edge WAF note: Cloudflare edge blocks bare default `Python-urllib` POST `User-Agent` (`403`), whereas standard browser requests and SDKs using explicit User-Agents (`AyushLM-Eval/1.0`) succeed with `200`.
