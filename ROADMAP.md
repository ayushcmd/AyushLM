# AyushLM Roadmap

This roadmap separates completed milestones, deferred items, and exploratory ideas.

## Completed Releases & Milestones

### V1.0.0 — Centralized Personal Language Intelligence Foundation
- Hybrid intent router (Routes A–F) with `< 25 ms` deterministic fast-paths.
- Cloudflare D1 personal knowledge engine (99 records, 699 tags, 1,160 multilingual aliases across English, Hindi, and Hinglish).
- Hono API Gateway on Cloudflare Workers with PBKDF2 owner auth, scoped developer API keys (`aylm_*`), sliding-window rate limiting, and OpenAI-compatible SSE streaming.
- Embeddable zero-dependency web widget (`ayushlm-widget.js`) and OpenAPI 3.1.0 contract.

### V1.5.0 — Blue Glass Experience (2026-11-28)
- Official Blue Glass branding, logo/favicon suite, and Blue Glass / Pearl Glass themes.
- Canvas 2D ambient stardust particles on the welcome screen with `prefers-reduced-motion` and `document.hidden` support.
- Instant direct startup (removed splash screen and video assets).

### V2.0 — Unified Intelligence & Live Voice (Release Preparation)
- **Phase 1 (Unified Intelligence Engine):** Verified `gemini-3.1-flash-lite` general-conversation fallback alongside Groq primary inference (`openai/gpt-oss-20b` / `120b`), D1 quota ledger (`provider_usage_counters`), and Studio provider diagnostics.
- **Phase 2 (AyushLM Live Voice):** Server-mediated `gemini-3.8-live` native audio WebSocket relay, `lookup_public_knowledge` D1 tool, shared D1 concurrency leases, ongoing token/audio budget enforcement, 30s RMS speech inactivity detection, and Blue Glass reactive orb UI.
- **Phase 3 (Release Preparation):** Apache-2.0 licensing, community health documentation, security audit, and release packaging.

## Deferred Work

- **OpenRouter Activation:** Adapter and privacy gates are implemented (`OPENROUTER_ENABLED=false`), deferred until a compatible free endpoint passes strict `data_collection=deny` verification and explicit downstream-host approval.
- **Multi-Model Collaboration:** Implemented behind `INFERENCE_COLLABORATION=false`; kept disabled by default after paired evaluation showed higher latency without measurable quality gain.

## Exploratory Ideas (Unscheduled)

- D1 FTS5 / hybrid vector retrieval (`BL-02`, `BL-04`).
- Multi-turn D1 conversation memory (`BL-05`) and automated R2 backups (`BL-06`).
- Cloudflare Access / Zero Trust wrapping for `/studio` (`BL-03`).
