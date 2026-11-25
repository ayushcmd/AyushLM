# ADR-026: Same-Origin Cloudflare Pages Function Proxy & Worker Service Binding

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure

## Context

Deploying `apps/web` to `https://ayushlm.pages.dev` and `apps/gateway` to `https://ayushlm-api.ayushcmd08.workers.dev` places UI and API on separate public origins (`pages.dev` vs `workers.dev`). In modern browsers, cross-site cookies fail or trigger CSRF/SameSite restrictions (`SameSite=Lax` / third-party cookie blocking), risking broken Owner Studio logins on Safari, Chrome, and mobile browsers.

## Decision

1. **Same-Origin `/api/*` Pages Function Proxy:** Deploy `apps/web/functions/api/[[path]].ts` forwarding allowlisted prefixes (`/health`, `/auth/*`, `/v1/*`) from `https://ayushlm.pages.dev/api/<rest>` directly to `/<rest>` on `ayushlm-api` via Cloudflare **Worker Service Binding** (`AYUSHLM_API`). Unexpected paths (e.g., `/api/secret/probe`) return `404` immediately (`proxy_route_not_allowed`).
2. **Unbuffered Streaming & Cookie Integrity:** Forward `ReadableStream` bodies unbuffered with `Cache-Control: no-store` on `/auth/*` and `text/event-stream` SSE responses, set `X-Forwarded-Host` so `csrfProtectionMiddleware` validates `Origin === https://ayushlm.pages.dev`, and set `ayushlm_session` with `HttpOnly; Secure; SameSite=Lax; Path=/`.
3. **Retain Direct Worker URL for External API Consumers:** Configure `AyushLMApiClient` to default to `/api` in Vite production builds (`import.meta.env.PROD`), while preserving `https://ayushlm-api.ayushcmd08.workers.dev` and `/api/v1/chat/completions` for server-to-server Bearer API key clients, hardened via explicit `ALLOWED_ORIGINS` CORS filtering on the Worker.

## Consequences

- **Positive:** First-party authentication cookies and SSE streams work identically across desktop and mobile browsers without public internet double-hops between Pages and Workers.
- **Note Discovered in Live Testing:** Cloudflare edge WAF filters default Python `urllib` User-Agents (`403`) on public `*.pages.dev/api` POST requests; automated clients and SDKs should send an explicit descriptive `User-Agent` (such as `AyushLM-Eval/1.0`) or integrate directly against the Worker endpoint with Bearer keys.
