# ADR-027: 100% Free-Tier Cloudflare Production Deployment Architecture

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure

## Context

Owner requirements mandate zero monthly infrastructure spending (`$0/month`), zero upfront billing activation, full control over source data in Cloudflare D1, and verified reliability within Cloudflare Free plan bounds—specifically the **Workers Free 10 ms CPU ceiling** per request.

## Decision

1. **Cloudflare Free Service Topology:**
   - **Frontend Hosting & Proxy:** Cloudflare Pages project `ayushlm` (`https://ayushlm.pages.dev`, static Vite bundle `~367 kB` JS / `~101 kB` gzip + `functions/api/[[path]].ts`).
   - **Edge API Gateway:** Cloudflare Worker `ayushlm-api` (`https://ayushlm-api.ayushcmd08.workers.dev`, uploaded `497.02 KiB / 106.78 KiB` gzip, `10 ms` startup time).
   - **Database:** Cloudflare D1 database `ayushlm-production` (`a6242e92-afa1-4255-9e71-4b3f56e404c5`, APAC region, `0.72 MB` initial synced size).
   - **Generative Inference:** Groq Cloud Free Tier (`openai/gpt-oss-20b` + `openai/gpt-oss-120b`), key stored encrypted as Wrangler Secret `GROQ_API_KEY`.
2. **Empirical CPU Ceiling Verification (`PBKDF2`):** Verified live `POST /auth/login` (salted `100,000`-iteration PBKDF2-SHA-512) succeeds cleanly on deployed Workers Free (`HTTP 200`, `789–832 ms` end-to-end RTT without triggering Cloudflare Error 1102 CPU overrun). Note that D1, fetch wait, and Groq streaming wait do NOT count against Worker CPU milliseconds.
3. **Production Secret Isolation:** Store `GROQ_API_KEY`, `OWNER_PASSWORD_SALT`, and `OWNER_PASSWORD_HASH` strictly via `wrangler secret put --env production`—never in `wrangler.toml`, git, frontend bundles, or `.dev.vars`.

## Consequences

- **Positive:** Operates end-to-end globally over HTTPS at `$0/month` within documented free limits (`100k` Worker requests/day, `5M` D1 reads/day, `100k` D1 writes/day, `500` Pages builds/month, `1,000` Groq RPD / `200k` TPD).
- **Mitigation:** Deterministic routing (`Route A/B`) offloads identity, factual lookups, and project listings away from Groq quota; D1 `provider_usage_counters` applies a `90%` safety ceiling (`900 RPD`, `180k TPD`) to prevent hard upstream lockouts.
