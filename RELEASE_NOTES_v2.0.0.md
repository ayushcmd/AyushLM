# AyushLM v2.0.0 — Unified Intelligence & Live Voice

**Tag:** `v2.0.0` (Stable Major Release)  
**Comparison:** [`v1.5.0...v2.0.0`](https://github.com/ayushcmd/AyushLM/compare/v1.5.0...v2.0.0)

---

## Overview

**AyushLM v2.0.0 — Unified Intelligence & Live Voice** introduces unified multi-provider text routing with verified Gemini fallback and **AyushLM Live**, a native real-time bidirectional voice interface grounded in AyushLM's verified public knowledge base — all operating within a `$0.00/month` free-tier Cloudflare architecture.

## Key Highlights

- **Unified Intelligence Engine:** Groq (`openai/gpt-oss-20b` / `120b`) primary inference paired with verified `gemini-3.1-flash-lite` general-conversation fallback and atomic D1 quota accounting (`provider_usage_counters`).
- **AyushLM Live Real-Time Voice:** Native `16 kHz` PCM input / `24 kHz` PCM output conversations powered by `gemini-3.8-live` over server-mediated WebSockets (`/v1/voice/ws`), supporting English, Hindi, Hinglish, and natural barge-in interruptions.
- **Public Knowledge Grounding:** Controlled `lookup_public_knowledge` tool strictly isolated to D1 `visibility = 'public'` records.
- **Blue Glass Voice Orb UI:** Reactive Canvas 2D glass sphere with real audio RMS metering, Pearl Glass light-mode support, `prefers-reduced-motion`, and optional ephemeral captions.
- **Open-Source & Community Ready:** Licensed under **Apache License 2.0** (`LICENSE`, `NOTICE`) with explicit branding and personal-dataset exclusions (`BRANDING.md`), `PRIVACY.md`, `SECURITY.md`, and GitHub issue/PR templates.

## Application Previews

| Blue Glass Welcome (with Live Voice) | AyushLM Live — Speaking |
| :---: | :---: |
| ![Blue Glass Welcome](asset/public/previews/v2.0/chat-dark.webp) | ![Live Voice Speaking](asset/public/previews/v2.0/live-voice-speaking.webp) |

## Knowledge, Privacy & Security Architecture

- **Fail-Closed Private Boundary:** Private records (`visibility = 'private'`) are structurally excluded from public chat, Developer API keys (`public:read`), and Live Voice.
- **Voice-Specific Authorization:** `VOICE_ALLOW_PUBLIC_KNOWLEDGE` is isolated from Phase 1 text flags, `VOICE_ALLOW_PRIVATE_DATA` is unconditionally `false`, and permanent `GEMINI_API_KEY` credentials remain server-side.
- **Shared Concurrency & Budgets:** Atomic D1 leases enforce `1` global / `1` per-visitor active voice session (`90s` bounded TTL, `25s` independent renewal), `5` RPM / `90` RPD / `45,000` TPM / `90,000` TPD effective limits, `300s` max duration, and `30s` RMS speech inactivity timeout.
- **Zero Permanent Audio/Transcript Storage:** Raw audio and ephemeral captions are never persisted.

## Developer API & Compatibility

- Canonical model identifier remains **`ayushlm-v1`** (`POST /v1/chat/completions`, JSON & SSE streaming).
- External websites and portfolios (`ayushcmd/portfolio`) integrate via server-side proxies using `public:read` API keys (`60 req/min`).
- `/v1/voice/*` endpoints are application-specific features for the official AyushLM web app.

## Verification & Performance Summary

- **Automated Tests:** `153 / 153` passing (`110` Gateway Vitest, `28` Web Vitest, `15` Python `unittest`).
- **Builds:** Both TypeScript checks (`tsc --noEmit`), Vite production build (`399.87 kB` JS / `110.93 kB` gzip), and Cloudflare Pages Functions bundle build passed.
- **Known Limitations:** Free-tier provider quotas are shared per project; Gemini Free Tier may use submitted voice/text for product improvement; OpenRouter activation and multi-model collaboration remain disabled by default.

## License & Author

- **License:** Apache License 2.0 ([LICENSE](LICENSE)) — Branding and personal datasets excluded ([BRANDING.md](BRANDING.md)).
- **Author:** **Ayush Raj (`ayushcmd`)** — B.S. CSDA, IIT Patna &bull; [Portfolio](https://www.ayushcmd.me) &bull; `ayush_24a12res897@iitp.ac.in`


## Final identity and layout correction — deployed

A focused correction changes deterministic AyushLM identity in English, Hindi and Hinglish, handles explicit V2.0.0 version/model questions, and removes obsolete V1.0 persona text from active prompts. The `ayushlm-v1` developer API identifier remains stable. Voice availability in deterministic introductions follows the `VOICE_ENABLED` binding. The chat header correction from PR #24 is present on the latest main.

The shared Live Voice stage scrolls vertically with a sticky control bar and an orb sized to viewport height. Studio uses a constrained `100dvh` shell with independent main/sidebar scrolling. The rounded composer receives the visible focus ring; dialog content scrolls inside a `100dvh` limit. Settings reports v2.0.0. No voice protocol or database changes are included.

Local gateway tests: 110/110; web tests: 28/28; Python: 15/15, total 153/153. Both TypeScript checks and Vite production build passed. Chromium emulation covered 11 desktop/tablet/mobile/landscape sizes; initial voice heading, Back to Chat and Start Voice Session remained reachable with no horizontal overflow or page errors. `npm audit --omit=dev --audit-level=high` found zero vulnerabilities. This matrix does not replace authenticated Studio or physical-device microphone acceptance.

PR #25 was owner-merged at `fe2dfb0`; the corrected Worker and Pages are deployed and production identity/scrolling checks passed. See `plan-docs/v2-final-production-acceptance.md` for screenshots and evidence. Real owner Studio and physical-device acceptance, manual GitHub release publication and Issue #10 closure remain pending.

The proposed automatic Cloudflare CI/CD workflow is documented in `plan-docs/53-automatic-cloudflare-cicd.md`. It requires owner environment/credential setup and a successful post-merge automatic deployment before it can be described as operational. GitHub release publication remains manual.
