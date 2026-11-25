# Chapter 29 — Production Cloudflare Deployment, Edge Networking & Same-Origin Architecture

> **Phase 6 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [[[path]].ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web/functions/api/[[path]].ts), [apps/gateway/src/index.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/index.ts), [csrf.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/middleware/csrf.ts)

---

## 1. Definition
**Edge Same-Origin Production Deployment** pairs static global CDN hosting (Cloudflare Pages) with programmable edge compute (Pages Functions + Service Bindings -> Cloudflare Workers + D1) so browser authentication cookies, unbuffered Server-Sent Events (SSE), and security headers share one trusted HTTPS origin.

## 2. Why It Exists
Hosting `apps/web` on `ayushlm.pages.dev` and `apps/gateway` on `ayushlm-api.ayushcmd08.workers.dev` creates two distinct DNS origins (`pages.dev` vs `workers.dev`). Cross-origin cookies face browser `SameSite` and third-party cookie restrictions, especially in Safari and Chrome privacy modes. Same-origin `/api/*` routing eliminates cross-site cookie friction entirely.

## 3. Core Architecture & Request Lifecycle

```mermaid
sequenceDiagram
    participant U as Browser (ayushlm.pages.dev)
    participant PF as Pages Function (/api/[[path]].ts)
    participant W as Worker (ayushlm-api)
    participant D1 as Cloudflare D1 (APAC)
    participant G as Groq API

    U->>PF: POST /api/v1/chat/completions (Origin + Cookie)
    PF->>PF: Validate path allowlist (/health, /auth/, /v1/)
    PF->>W: env.AYUSHLM_API.fetch (X-Forwarded-Host, body stream)
    W->>W: CORS & CSRF check + Auth + D1 Rate Limit
    W->>D1: Indexed knowledge retrieval + quota check
    W->>G: Filtered public/general prompt (SSE stream)
    G-->>W: SSE token chunks
    W-->>PF: Unbuffered ReadableStream
    PF-->>U: Chunked SSE + Cache-Control: no-store
```

## 4. SPA Routing & Edge Asset Caching
- **Static Bundle Caching:** Vite outputs hashed assets (`dist/assets/index-*.js`, CSS) eligible for aggressive immutable CDN caching while `index.html` stays fresh.
- **Automatic SPA Fallback:** Omitting `404.html` lets Cloudflare Pages rewrite unknown UI routes (`/studio/system`) cleanly to `index.html` without hijacking `/api/*` Pages Function handlers.

## 5. CORS Allowlists vs. CSRF & Same-Origin Proxies
1. **CORS (`resolveAllowedCorsOrigin`)** protects cross-origin API callers: only `https://ayushlm.pages.dev` (plus preview `*.ayushlm.pages.dev` hashes and explicit `ALLOWED_ORIGINS`) receives `Access-Control-Allow-Origin` in production; arbitrary domains receive `null`.
2. **CSRF (`csrfProtectionMiddleware`)** inspects `Sec-Fetch-Site` and checks `Origin` against `X-Forwarded-Host || Host` for cookie mutations (`POST /api/v1/admin/*`). Programmatic `Bearer aylm_...` API calls skip cookie-CSRF checks cleanly because browsers never attach explicit Bearer headers automatically.

## 6. Edge WAF Behavior Discovered Live
During production benchmarking against `https://ayushlm.pages.dev/api`, Cloudflare's edge security layer rejected raw Python `urllib` POST requests carrying default `Python-urllib/3.x` headers (`HTTP 403`), whereas standard browser agents and SDKs specifying explicit identifiers (`User-Agent: AyushLM-Eval/1.0`) passed cleanly (`HTTP 200`). External developer API integrations should always declare clear client `User-Agent` headers or connect directly to `https://ayushlm-api.ayushcmd08.workers.dev`.

## 7. Production Observability, Operations & Rollback
- **Streaming Tail:** `npx wrangler tail --env production` inspects live edge Worker exceptions without storing sensitive prompts.
- **Immutable Rollbacks:** Both `wrangler rollback` (Worker versions) and Cloudflare Pages instant deployment pointer swaps restore prior healthy builds in seconds without mutating additive D1 schemas.

## 8. Common Mistakes & Pitfalls
1. Forgetting `duplex: 'half'` when forwarding `ReadableStream` bodies in Node/Web `Request` initializers (`TypeError: RequestInit: duplex option is required`).
2. Omitting `Cache-Control: no-store` on proxied `/auth/session` or SSE responses.
3. Passing secret tokens in `wrangler.toml` `[vars]` instead of `wrangler secret put`.
4. Breaking Service Binding CSRF checks by rewriting request `Host` without preserving `X-Forwarded-Host`.

## 9. Self-Check Questions
1. Why must `/api/[[path]].ts` enforce an explicit prefix allowlist (`/health`, `/auth/`, `/v1/`) rather than proxying every subpath?
2. How does a Cloudflare Service Binding differ from public `fetch('https://ayushlm-api...')` in latency, egress, and origin headers?
