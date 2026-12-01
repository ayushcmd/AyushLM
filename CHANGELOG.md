# Changelog

All notable changes to **AyushLM** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] — Embedded Integrated Voice & Spoken Introduction

### Added
- **Embedded Arrival Voice Consent (`VoicePermissionModal`):** Added a Blue Glass consent dialog on first `/embed` arrival offering **Enable Voice** and **Continue with Text**, requesting microphone access only after explicit visitor interaction and persisting decline decisions per session to avoid repeated prompts.
- **Native Spoken Visitor Introduction (`sessionManager.ts`):** Added a server-controlled one-time `{ type: 'intro' }` trigger in `startGeminiLiveRelay` (`EMBED_VOICE_INTRODUCTION_TEXT`) using Gemini Live's native audio engine, played once per visitor session after consent without replaying on refresh.
- **Unified Inline Voice Workspace (`useLiveVoice.ts`, `LiveVoiceView.tsx`, `VoiceOrb.tsx`):** Integrated reactive `VoiceOrb` directly above the accessible text `Composer` in `/embed` (with compact Mute, Captions, and End Voice controls, compact dock mode during active text threads, and mutual interruption coordination between typed and spoken turns).

## [Unreleased] — Secure Embedded Chat & Live Voice Mode

### Added
- **Embedded Iframe Mode (`/embed`):** Added a lightweight, responsive embedded surface reusing the existing Blue Glass / Pearl Glass chat UI, SSE streaming, Markdown rendering, welcome suggestions, ambient particles, appearance settings, and native **AyushLM Live** voice (`gemini-3.8-live`) without sidebar, history, Owner Login, Studio, or version/model badges.
- **Public-Only Isolated Request Paths:** Added `POST /v1/public/chat/completions` (JSON & SSE) and mounted `/v1/public/voice/status` + `/v1/public/voice/ws` on the Gateway with server-boundary `authMiddleware` enforcement (`public:read`, `20 RPM` public rate limit) and Pages Proxy credential stripping (`Cookie`/`Authorization` removed on `/v1/public/chat/completions` and `/v1/public/voice/*`).
- **Framing & Microphone Policies (`apps/web/functions/_middleware.ts`, `apps/web/public/_routes.json`):** Enforced `Content-Security-Policy: frame-ancestors https://www.ayushcmd.me https://ayushcmd.me` and `Permissions-Policy: microphone=(self)` on `/embed`, while protecting `/`, `/login`, `/studio/*`, and unexpected subpaths with `frame-ancestors 'none'` and `X-Frame-Options: DENY`.
- **Theme Synchronization & Isolation:** Added validated `?theme=dark|light|system` query parameter support, origin/source/schema-validated `postMessage` (`ayushlm:theme`) synchronization, in-memory ephemeral embedded conversation isolation, and graceful iframe microphone fallback linking to Full AyushLM.
- **Developer Documentation & Regression Coverage:** Authored [docs/developers/embedding.md](docs/developers/embedding.md), Gateway security tests (`apps/gateway/tests/embed_security.test.ts`), Frontend/Proxy/Framing tests (`apps/web/tests/embed_mode.test.tsx`), and cross-origin iframe harness (`scripts/verify_embed_mode.mjs`).

## [2.0.0] — Unreleased (Production Deployed at `fe2dfb0`; Awaiting Owner Acceptance and Manual GitHub Release) — AyushLM v2.0.0 — Unified Intelligence & Live Voice

### Added
- **Proposed Automatic Cloudflare CI/CD:** Main-push CI gates exact-SHA Worker/Pages deployment with target-specific cumulative change detection, a shared production slot, configuration checks, bounded smoke tests, sanitized evidence and controlled rollback. Owner activation and an actual automatic deployment remain pending.
- **Unified Provider Architecture:** Added `ProviderRegistry` routing, `gemini-3.1-flash-lite` general-conversation fallback, and `provider_usage_counters` D1 quota ledger.
- **Native Real-Time AyushLM Live Voice:** Server-mediated WebSocket relay (`/v1/voice/ws`) powered by `gemini-3.8-live` (`models/gemini-3.8-live`) with `16 kHz` PCM capture and `24 kHz` PCM playback.
- **Public Knowledge-Grounded Voice Conversations:** Controlled `lookup_public_knowledge` tool strictly querying D1 `visibility = 'public'` records.
- **Reactive Blue Glass Voice Orb:** Canvas 2D orbital glass sphere (`VoiceOrb`) with real RMS input/output metering, `prefers-reduced-motion`, and Pearl Glass light-mode adaptation.
- **Voice-Specific Eligibility & Privacy Controls:** Separate `GEMINI_LIVE_FREE_TIER_VERIFIED` gate, isolated `VOICE_ALLOW_PUBLIC_KNOWLEDGE`, forced `VOICE_ALLOW_PRIVATE_DATA=false`, and explicit Free Tier visitor disclosure.
- **Shared Session Enforcement & Diagnostics:** Atomic D1 concurrency leases (`global=1`, `visitor=1`), ongoing token/audio budgets (`45,000` effective TPM / `90,000` effective TPD), and minimal Studio voice diagnostics.
- **Apache-2.0 Licensing & Community Documentation:** Added `LICENSE`, `NOTICE`, `BRANDING.md`, `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `PRIVACY.md`, `CITATION.cff`, `ROADMAP.md`, and `.github/` issue/PR templates.

### Changed
- Updated provider routing (`prefer_groq`) and Pacific-reset D1 quota accounting.
- Updated `docs/developers/README.md` with V2.0 Live Voice scope notes and `ayushcmd/portfolio` integration readiness contract.
- Redesigned `README.md` with V2.0 architecture diagrams (Mermaid) and optimized WebP application previews (`asset/public/previews/v2.0/`).

### Fixed
- Corrected V2.0.0 assistant identity in English, Hindi and Hinglish; removed the obsolete chat header version badge and improved voice, Studio, modal and composer scrolling/focus behavior.
- Persisted the owner-approved nonsecret production provider and voice bindings in `wrangler.toml` after a redeploy exposed Wrangler's replacement of omitted dashboard-managed variables.
- Resolved shared D1 lease renewal (requiring both global and visitor leases with non-expired check and independent `25s` renewal terminating on failure).
- Fixed per-window token reservation reconciliation across minute and Pacific daily boundaries without subtracting unrelated sessions' usage.
- Serialized concurrent voice budget checks to prevent unchecked audio forwarding while reservations are pending.
- Hardened audio throughput (`240 KB / 5s`), strict base64/PCM16 alignment, and `30s` RMS speech inactivity detection.

### Security
- Enforced server-side `GEMINI_API_KEY` isolation, public-only D1 tool execution, and credential-pattern filtering.
- Completed repository-wide secret scan across tracked files and Git history (`0` real secret leaks).

### Deferred
- **OpenRouter Activation:** Adapter and privacy gates retained (`OPENROUTER_ENABLED=false`) pending a strict-policy compatible free endpoint.
- **Optional Multi-Model Collaboration:** Implemented behind `INFERENCE_COLLABORATION=false` (disabled by default after paired evaluation showed higher latency without measurable quality gain).

## [1.5.0] - 2026-11-28 — Blue Glass Experience

### Added
- **Official Blue Glass Branding (`Change 01`):** Replaced silver crystalline artwork with the canonical owner-provided blue glass A logo (`asset/public/branding/ayushlm_logo.png`) across chat, login, Studio, and metadata. Generated lossless `logo.webp` (132.39 KB) and full multi-resolution favicon suite (`favicon.ico` [16x16, 32x32, 48x48], `apple-touch-icon.png`, PWA icons).
- **Premium Glassmorphism Theme (`Change 02`):** Introduced responsive Blue Glass dark theme and Pearl Glass light theme with translucent glass panels, floating header/sidebar, and crisp accessible contrast.
- **Interactive Ambient Stardust Particles (`Change 03`):** Engineered high-performance Canvas 2D ambient stardust particles around the logo on the welcome screen with mouse/touch dispersion, spring return physics, persistent `Animated Background` toggle in Settings, `prefers-reduced-motion` compliance, and `document.hidden` tab suspension.
- **Dedicated Regression Test Coverage:** Added `apps/web/tests/v1_5_features.test.tsx` testing instant startup, canvas mounting, settings persistence, and theme switching, bringing total automated test count to **93 / 93 passed (100%)**.

### Changed
- **Instant Direct Startup (`Change 04`):** Application now opens directly into the chat interface without introductory splash overlays, artificial readiness timers (900 ms), fade delays (260 ms), or 4-second safety fallbacks. Local browser testing recorded a warm-cache median time-to-usable of 665.5 ms (mean 666.75 ms, range 592–744 ms) compared to 3,955 ms for cold launch.

### Removed
- **Introductory Video Assets & Splash Screen:** Removed `apps/web/public/branding/intro.mp4` (183,673 bytes) and `intro.webm` (212,732 bytes), eliminating 396,405 bytes (396.405 kB decimal / 387.11 KiB binary) of video files from the production web bundle. Deleted `SplashScreen.tsx` and `SplashScreen.css`.

## [1.0.0] - 2026-11-25

### Added (Phase 7 — Final Production Acceptance, Multi-Site Integration, CI/CD & Official Release)
- **Multi-Site Integration Suite (`integrations/`):**
  - Engineered zero-dependency `< 15 kB` vanilla JavaScript embeddable conversational widget (`integrations/widget/ayushlm-widget.js`) with Graphite dark theme, suggested chips, and native SSE streaming.
  - Created interactive showcase testbed (`integrations/widget/index.html`).
  - Implemented multi-language reference clients and proxies: Node.js / Express backend proxy (`integrations/examples/nodejs/`), Python standard-library client (`integrations/examples/python/client.py`), and Cloudflare Worker serverless forwarder for Jamstack websites (`integrations/examples/serverless-proxy/`).
- **Developer API Contract & OpenAPI 3.1.0 Specification (`docs/developers/`):**
  - Published comprehensive OpenAPI 3.1.0 specification (`docs/developers/openapi.yaml`) defining `/health`, `/v1/models`, `/v1/chat/completions`, and `/v1/public/chat`.
  - Authored a 25-section Developer Integration Guide (`docs/developers/README.md`) covering authentication, streaming chunk schemas, error codes, rate limits, and language SDK examples.
- **CI/CD Pipeline & Pages Functions Regression Prevention (`.github/workflows/`):**
  - Implemented continuous integration workflow (`.github/workflows/ci.yml`) validating lockfiles, zero credential leaks, TypeScript typechecks, Gateway Vitest (54 tests), Web Vitest (15 tests), Python unittests (15 tests), production bundle budgets, and Pages Functions structure.
  - Implemented controlled deployment workflow (`.github/workflows/deploy.yml`) with mandatory working directory enforcement (`--workspace=apps/web`) and post-deployment smoke probing (verifying `/api/health` 200 OK and anti-405 login status).
- **Studio Telemetry Clarifications (`apps/web/`):**
  - Clarified Developer API Key Telemetry labels in `StudioOverview.tsx` and `StudioAnalytics.tsx` to explicitly indicate that request volume and latency charts track authenticated Developer API integrations.
- **Architectural Reports & Living Curriculum (`plan-docs/`, `study-lm/`):**
  - Authored Phase 7 reports 44 through 50: Multi-Site Integration Architecture, Developer API Reference, CI/CD Regression Prevention, Operations & Incident Response Runbook, Rollback & Disaster Recovery Procedures, Final Performance & Cost Audit, and Release Readiness Report.
  - Authored curriculum Chapters 31 through 36 covering API integration engineering, multi-application AI architectures, streaming SSE protocols, CI/CD edge release engineering, production edge security hardening, and complete system architecture synthesis.
  - Updated `GLOSSARY.md`, `QUESTIONS.md`, `LEARNING-ROADMAP.md`, `LEARNING-LOG.md`, and `README.md`.

## [0.6.0] - 2026-11-25

### Added (Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure)
- **Groq-Only V1.0 Architecture (`ADR-023`–`025`, Migration `0004`):** Standardized production generative AI exclusively on Groq Cloud (`openai/gpt-oss-20b` default, `openai/gpt-oss-120b` complex reasoning & alternate model retry), disabled active Ollama/Qwen registrations (`OLLAMA_ENABLED=false`, `ollama_enabled=0`), discontinued GCP Cloud Run containers while preserving historical Phase 1–5 baselines, enabled approved public dataset excerpts on Groq, and served deterministic D1 summaries + explicit Privacy Boundary Notices for private synthesis queries (`0` Groq traffic).
- **Cloudflare Free-Tier Deployment & Same-Origin Proxy (`ADR-026`, `ADR-027`):** Provisioned remote `ayushlm-production` D1 (APAC/`SIN`), deployed `ayushlm-api` Worker (`https://ayushlm-api.ayushcmd08.workers.dev`), deployed `ayushlm` Cloudflare Pages (`https://ayushlm.pages.dev`) with `apps/web/functions/api/[[path]].ts` + Worker Service Binding (`AYUSHLM_API`), enforced hardened production `ALLOWED_ORIGINS` CORS, wired `X-Forwarded-Host` CSRF continuity, and configured Wrangler encrypted Secrets (`GROQ_API_KEY`, `OWNER_PASSWORD_SALT`, `OWNER_PASSWORD_HASH`).
- **Remote Knowledge Sync & Schema Hardening (`ingestion/cli.ts`, `adminKnowledge.ts`):** Added `--remote` transaction-free batching to `cli.ts` (syncing `4` sources / `99` public records / `699` tags / `1,160` aliases in `61.51 ms`; idempotency verified `0 added / 0 updated`) and fixed parent `'admin-manual'` FK initialization on fresh D1 databases.
- **Studio UI Updates & Comprehensive Verification (`phase6_cloudflare.test.ts`, `phase6_proxy_ui.test.tsx`):** Updated Studio System, Overview, Playground snippets, and Settings copy for Groq Cloud V1.0; passed **83 / 83** automated tests (`53` Gateway Vitest, `15` Web Vitest, `15` Python `unittest`), **18 / 18 (100.0%)** live `evaluate_phase5b.py` on `https://ayushlm.pages.dev/api`, live canary private isolation, and live Chromium desktop/mobile E2E (`0` console/HTTP errors); authored ADRs `023`–`027`, Reports `34`–`42`, and `study-lm/` Chapters `21`, `29`, and `30`.

### Added (Phase 5B — Multi-Model Routing, Hosted Groq Integration & Natural Conversational Intelligence)
- **Extensible Multi-Provider Architecture (`apps/gateway/src/inference/`):** Added typed `ProviderCapability` contracts (`capabilities.ts`), `ProviderRegistry` with circuit-breaker cooldown windows (`registry.ts`), standardized `ProviderError` & rate headers (`provider.ts`), and native Web Fetch zero-SDK **`GroqInferenceProvider`** supporting `openai/gpt-oss-20b` and `openai/gpt-oss-120b` (`groq.ts`) alongside local `OllamaProvider` (`ollama.ts`).
- **Fail-Closed External Privacy Policy & Free-Tier D1 Quotas (`privacyPolicy.ts`, `usage.ts`, Migration `0003`):** Applied D1 migration `0003_multi_provider_intelligence.sql` (`inference_settings`, `provider_usage_counters`, `inference_telemetry_events`); locked `GROQ_ALLOW_PRIVATE_DATA=false` and `GROQ_ALLOW_PUBLIC_KNOWLEDGE=false` defaults, atomic `10%`-headroom RPM/RPD/TPM/TPD D1 quota reservation, credential scrubbing, and bounded pre-first-token failover (`fallback.ts`).
- **Dynamic Project Inventory & Natural Dialogue (`projectInventory.ts`, `conversationState.ts`, `responsePolicy.ts`):** Resolved Failures A, B, and C cleanly—dynamic D1 catalog returns all `13` flagship projects (`"detailed summary"`), tracks untruncated `mentionedProjectIds` across turns so `"what about other projects"` renders the `25` additional repos cleanly without repeating or hallucinating, resolves ordinal follow-ups (`#2 -> Dollar Hegemony`), fixes bare `'you'`/`"Explain simply"` RAG trapping, and adds warm `casual_chat`, `humor_request`, `creative_hypothetical`, and Helpful Uncertainty (`ROUTE_E_HELPFUL_UNCERTAINTY`).
- **Owner Inference Controls & Frontend Resilience (`adminInference.ts`, `apps/web/`):** Added Owner-only `GET /v1/admin/inference` and `PUT /v1/admin/inference/settings` (`403` rejecting `allow_private_external: true`), Studio Multi-Provider Control UI (`/studio/system`), responsive mobile tabs (`StudioLayout.tsx`), SSE `interrupted_stream` Retry controls (`client.ts`, `MessageItem.tsx`), and updated prompt starters (`EmptyChatState.tsx`, `Composer.tsx`).
- **Verification & Curriculum (`ADR-018..022`, Reports `25–33`):** Added `multi_provider.test.ts` (`9` tests) and `multi_provider_ui.test.tsx` (`3` tests) reaching **76 / 76** passing unit tests, **18 / 18 (100.0%)** live `evaluate_phase5b.py`, verified Chrome E2E (`1280x800` & `390x844`), and expanded `study-lm/` Chapters `22`, `24`, and `26–28`.

### Added (Phase 5 — Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation)
- **Hybrid Intelligence Router (`apps/gateway/src/intelligence/`):** Added six-route orchestration (`Routes A–F`) separating assistant meta-identity (`APPLICATION_IDENTITY`), deterministic D1-backed fact/Markdown table extraction (`directAnswer.ts`), localized zero-hit abstention, underspecified clarification, general knowledge, and focused RAG synthesis (`ADR-012`–`015`).
- **NLP Normalization & Retrieval Hardening:** Preserved Roman numeral curriculum phrases (`semester i..viii`, `elective i`), fixed JavaScript `\b` Unicode mismatches on Devanagari (`सुपरहीरो`), enforced `bank`/`account`/`gaming` word boundaries with longer-word English inflections, masked negative contact placeholders, and blocked public school-marks queries cleanly.
- **Bounded Context & Streaming Guardrails (`ADR-014`, `ADR-017`):** Stripped untrusted client `system` roles, orphaned user turns, `CANONICAL_ABSTENTION` pairs, and assumption preambles; added bounded 84c-prefix / 96c-tail `StreamingResponseSanitizer` rewriting first-person impersonation, fabricated birthplaces, and injected suffix tokens.
- **Security & Frontend Persistence Fixes:** Enforced SHA-256 `timingSafeEqual` comparison, salted PBKDF2 fail-closed auth, 5-attempt login lockout (`429 Retry-After`), session fixation cleanup, CSRF perimeter middleware (`csrf.ts`), atomic `DB.batch` API key rotation, `db.deleteMessage()` IndexedDB regenerate cleanup, TTFT metric display, and Playground parameter forwarding.
- **Comprehensive Evaluation & Documentation (`ADR-012..017`, Reports `19–24`):** Preserved baseline `Suite A` (`21/30 = 70.0%`), verified live `Suite B` (`60/60`, MRR `0.9674`), `Suite C` (`16/16` scenarios, `62/62` turns), `Suite D` (`24/24` multilingual), `Suite E` (`7/7` adversarial + `10/5` D1 burst), `T=0.2` sweep, live Chromium E2E, and added `study-lm/` Chapters `02`, `04`, and `05`.

---

### Added (Phase 4 — Modern Frontend Engineering, Graphite Glass UI & AyushLM Studio)
- **Canonical React 19 Frontend (ADR-011):** Consolidated user chat and administrative studio into a single high-performance SPA in `apps/web` with Vite 6, Tailwind CSS, Lucide icons, and zero multi-app fragmentation.
- **Graphite Glass Design System:** Engineered custom 70% glassmorphism + 30% minimal theme with semantic CSS variables, GPU layer promotion via `will-change: transform`, and WCAG 2.1 AA accessible contrast ratios ($>14:1$).
- **Branding & Splash Screen:** Integrated official animated splash screen (`SplashScreen.tsx`, `SplashScreen.css`, `logo.webp`, `wordmark.webp`) with fallback loading progress and session flags.
- **Local IndexedDB Persistence (`ayushlm_chat_v1`):** Engineered asynchronous, transactional client storage using typed `idb` with guest/owner namespace isolation, temporary incognito chat, and JSON/Markdown backup export/import.
- **Web Streams SSE Ingestion:** Built streaming reader consuming Server-Sent Events via `ReadableStreamDefaultReader` and `TextDecoder({ stream: true })` with user-initiated `AbortController` cancellation and immediate JSON abstention fallback.
- **ChatGPT-Style Chat Experience:** Built responsive chat layout with collapsible sidebar, chronological threads, XSS-safe markdown rendering, code block copy buttons, and expandable knowledge citation pills.
- **AyushLM Studio Administration:** Built 9 dedicated administrative views:
  - *Overview:* Metric summaries, health status, and quick action shortcuts.
  - *Knowledge:* Full CRUD table, live search, category filtering, and modal with default-private guardrails.
  - *Datasets:* Source file listing, SHA-256 hashes, sync status, and Markdown preview.
  - *API Keys:* Active keys, prefixes, scopes, rate limits, and generation modal with 1-time secret disclosure.
  - *Playground:* RAG prompt tester, temperature/top_p parameter sliders, and cURL/JS/Py snippet generator.
  - *Analytics:* Telemetry graphs, request volumes, token usage, status code breakdown, and audit logs.
  - *Evaluations:* Benchmark comparison runner (Suite A vs Suite B).
  - *System:* Provider health status (`ayushlm-v1`), D1 connection, and memory usage.
  - *Settings:* Owner profile and configuration management.
- **Automated Visual Verification:** Created Playwright Chromium test harness (`scripts/capture_screenshots.mjs`) capturing 15 high-DPI screenshots across desktop and mobile into `plan-docs/screenshots/`.
- **Backend Optimization & Hardening:** Enforced `think: false` on Ollama payloads (slashing generation latency by 3.6x), atomic `db.batch([insert, count])` rate limiting in D1, and `timingSafeEqual` PBKDF2 hash verification.
- **Curriculum Expansion (`study-lm/`):**
  - Authored `19-frontend-and-ui-engineering/` (React 19 Fiber reconciliation $\mathcal{O}(N)$, GPU glassmorphism, Web Streams SSE ingestion, XSS defenses).
  - Updated `20-browser-storage/`, `GLOSSARY.md`, `QUESTIONS.md`, `LEARNING-ROADMAP.md`, and `LEARNING-LOG.md`.

---

### Added (Phase 3 — Centralized API Gateway, Authentication & Developer Infrastructure)
- **Single-Owner Edge Authentication:** Implemented PBKDF2 (100,000 iterations HMAC-SHA-256) password verification, 256-bit CSPRNG session tokens, SHA-256 token hashing at rest in `owner_sessions`, and secure HTTP-only cookies (`/auth/login`, `/auth/logout`, `/auth/session`) with zero public user registration.
- **Structured API Key Lifecycle:** Designed two-component keys (`aylm_<env>_<keyId>_<secret>`) with 256 bits of entropy, $O(1)$ prefix B-Tree indexing, SHA-256 secret hashing, one-time disclosure, constant-time verification (`timingSafeEqual`), revocation, and atomic rotation (`/v1/admin/api-keys`).
- **Granular Scope Authorization:** Implemented middleware enforcing `public:read`, `private:read`, and `admin:write` scopes with database-level SQL query isolation preventing private knowledge records from entering memory for public callers.
- **Atomic Sliding-Window Rate Limiting:** Authored and applied migration `0002_add_owner_sessions_and_rate_limits.sql` adding `rate_limit_events` table; implemented sliding-window counter in D1 complying with RFC 6585 (`HTTP 429 Too Many Requests`, `Retry-After`, `X-RateLimit-*` headers).
- **OpenAI-Compatible Chat Gateway & SSE Streaming:** Implemented `GET /v1/models`, `POST /v1/chat/completions` supporting both JSON and real-time Server-Sent Events (`text/event-stream`), `POST /v1/public/chat`, `POST /v1/owner/chat`, generic `InferenceProvider` interface, and client `AbortSignal` cancellation.
- **Administrative Knowledge & Telemetry:** Full CRUD endpoints for knowledge records (`/v1/admin/knowledge`), request logging (`request_logs`), and analytics overview (`/v1/admin/analytics`).
- **Empirical Latency Profiling:** Built `labs/evaluation/profile_latency.py`; established that Gateway + SQL retrieval executes in < 30 ms (< 0.2% of total time) and diagnosed the 9.66s latency root cause (Qwen3 generating 600–1,100 thinking tokens on CPU).
- **Vitest Test Suites:** Added 4 new test suites in `apps/gateway/tests/` (`auth.test.ts`, `keys.test.ts`, `ratelimit.test.ts`, `chat_api.test.ts`), bringing Vitest tests to 24/24 passed and total automated tests to 39/39 passed.
- **Developer Integration Documentation:** Authored `plan-docs/18-api-integration-guide.md` with complete examples in cURL, PowerShell, Python, JavaScript, and OpenAI SDK.
- **UI/UX Strategy & Decision Records:** Authored `plan-docs/09-ui-ux-design.md`, updated `plan-docs/KNOWN-ISSUES.md`, and accepted ADR-005, ADR-006, ADR-007, ADR-008, ADR-009, and ADR-010.
- **Curriculum Knowledge Expansion (`study-lm/`):**
  - `12-networking-and-http/` (TCP/TLS, HTTP lifecycle, SSE vs WebSockets, streaming backpressure, AbortSignal)
  - `13-backend-and-api-engineering/` (Serverless edge, Hono internals, RegExpRouter, onion middlewares, provider abstraction)
  - `16-applied-cryptography/` (CSPRNG, Shannon entropy, SHA-256 vs PBKDF2, constant-time verification, timing attacks)
  - `18-rate-limiting-and-distributed-systems/` (CAP theorem, storage tiers, sliding-window log, RFC 6585, exponential backoff with full jitter)
  - `20-browser-storage/` (Cookies vs LocalStorage vs IndexedDB, main-thread blocking, Structured Clone Algorithm, eviction defense)
  - Updated `GLOSSARY.md` (12 new terms), `QUESTIONS.md` (5 deep-dive questions), `LEARNING-ROADMAP.md`, and `LEARNING-LOG.md`.

---

### Added (Phase 2 — Personal Knowledge Engine, Hybrid Sync & D1 Database)
- **Protected Dataset Storage:** Added `.gitignore` rules for `ayush_datasets/` and personalized evaluation outputs; verified 0 secrets in owner Markdown files.
- **Monorepo Gateway Foundation:** Configured root npm workspaces (`apps/*`) and initialized `apps/gateway` with Hono, Zod, Cloudflare Workers types, Wrangler, and Vitest.
- **Dependency Register:** Authored `plan-docs/15-dependency-register.md` recording all runtime, development, and external tool dependencies with license and security postures.
- **Cloudflare D1 Relational Schema:** Authored and applied `apps/gateway/migrations/0001_initial_knowledge_schema.sql` creating 7 normalized tables (`knowledge_sources`, `knowledge_records`, `knowledge_tags`, `knowledge_aliases`, `sync_conflicts`, `api_keys`, `request_logs`) with foreign keys and B-Tree indexes.
- **Heading-Aware Markdown Parser:** Implemented `apps/gateway/src/ingestion/parser.ts` supporting H1/H2/H3 traversal, table integrity preservation, deterministic slugging, tag extraction, and multilingual alias generation.
- **Hybrid Synchronization Engine:** Implemented `apps/gateway/src/ingestion/sync.ts` computing SHA-256 digests, detecting modifications, managing incremental versions, handling conflict tracking, and executing idempotent updates.
- **Knowledge Ingestion CLI:** Implemented `apps/gateway/src/ingestion/cli.ts` (`npm run knowledge:ingest`); successfully ingested 99 active records across 4 owner datasets into local D1.
- **Multilingual Retrieval Engine:** Implemented `apps/gateway/src/retrieval/normalizer.ts` (NFKC normalization, multilingual stopwords, Hindi detection) and `apps/gateway/src/retrieval/engine.ts` with Topical Discrimination Filtering and cross-script alias matching.
- **Deterministic Abstention & Prompt Protection:** Implemented `apps/gateway/src/retrieval/context.ts` providing sub-millisecond deterministic abstention (`"I do not have that information about Ayush Raj yet."`), context budgeting ($\le 1200$ tokens), and strict XML delimiter defense against prompt injection.
- **Vitest & Python Test Suites:** Authored 4 TypeScript test suites in `apps/gateway/tests/` (15/15 passed); verified all 15 Python unit tests continue to pass.
- **Personalized Evaluation Benchmark:** Implemented `labs/evaluation/evaluate_personalized.py` running Suite B (25 personalized cases): achieved 84.0% pass rate, 0.00% hallucination rate, and 100% unknown-fact abstention.
- **Empirical Evaluation Report:** Authored `plan-docs/16-phase-2-evaluation-report.md` comparing Phase 1 Baseline (Suite A) with Phase 2 Personalized (Suite B).
- **Curriculum Expansion (`study-lm/`):**
  - `14-databases-and-sql/` (RDBMS, SQLite architecture, B-Tree indexing math, prepared statements, ACID)
  - `21-cloudflare-infrastructure/` (V8 Isolates vs containers, Cloudflare D1, Wrangler emulation, environment bindings)
  - `11-javascript-and-typescript/` (Structural typing, runtime Zod validation, repository pattern)
  - `08-prompt-engineering/` (In-context learning, context budgeting, delimiter injection defense)
  - `09-rag-and-retrieval/` (Heading-aware chunking, Global Subject Anchor problem, topical discrimination)
  - `GLOSSARY.md` (11 new terms added) and `LEARNING-LOG.md` updated.
- **Architectural Decision Records:**
  - `plan-docs/decisions/003-d1-operational-source-of-truth.md` (ADR-003)
  - `plan-docs/decisions/004-heading-aware-chunking-strategy.md` (ADR-004)

---

## [1.0.0-alpha.0] - 2026-11-24

### Added (Phase 1 — Local LLM Foundation & Evaluation Suite)
- Custom Ollama model `ayushlm-v1` compiled with anti-hallucination system prompt, $T=0.3$, and 2,048 context.
- Reproducible 30-case evaluation dataset in `data/evaluation_prompts.json` across 7 testing categories.
- Test fixtures in `data/knowledge.eval.json` with safe public records and synthetic private test fixtures.
- Evaluation and benchmarking harness in `labs/evaluation/` (`evaluate.py`, `benchmark.py`, `metrics.py`).
- Unit test suite expanded with `tests/test_evaluation.py` (15/15 tests passing).
- Comprehensive empirical evaluation report in `plan-docs/14-phase-1-evaluation-report.md`.
- In-depth study curriculum chapters in `study-lm/06-model-inference`, `study-lm/15-authentication-and-security`, `study-lm/17-testing-and-evaluation`, `study-lm/25-production-engineering`.

### Changed
- Refined evaluation terminology across all documentation to clearly distinguish unit test pass rate, live inference pass rate, factual accuracy, hallucination rate, groundedness, abstention accuracy, authorization correctness, and response latency.
- Mathematically verified and documented the nominal 0.6B tag vs 751.63M parameter count discrepancy using direct GGUF metadata.

### Added (Phase 0 — Project Foundation)
- Initial repository foundation, planning architecture (`plan-docs/`), and study curriculum (`study-lm/`).
- Verified local environment (Git 2.45, Python 3.14, Node 24, Ollama 0.40).
- Offline keyword retrieval and inference lab (`labs/chat.py`) with initial unit tests (`tests/test_chat.py`).
