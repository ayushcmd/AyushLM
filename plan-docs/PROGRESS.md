# AyushLM Development Progress Tracker

> **Single Source of Truth for Project Status**  
> **Last Updated:** 2026-12-01
> **Current Semantic Version:** `2.0.0` (published `v2.0.0`, upcoming `v2.5.0` on `main`)
> **Current Official Release:** `v2.0.0` (Tagged & Published)
> **Current Development Phase:** Three-Provider Intelligence & Production Hardening (`feat/advanced-intelligence-engine`, PR #33)
> **Current Milestone:** Completed response-depth optimization, Groq TPM reduction, intent-aware D1 fallback, resettable SSE inactivity watchdogs + Workers AI `enable_thinking: false` speedup, fail-closed `neurons_used` accounting, Gemini 3.8 Flash safety gating, CI/CD legacy-to-new Worker contract transition, and D1 `0005` migration runbook (`202/202` tests passing)

## Final Intelligence Optimization & Production Hardening checkpoint — 2026-12-01

- [x] Tuned adaptive response depth and Groq TPM retrieval budgets (`Q4`: `6,278` -> `1,928` chars; `Q5`: `6,176` -> `1,540` chars; `Q7`: `5,015` -> `1,483` chars; RAG passages capped at `720` chars, last 2 turns bounded).
- [x] Replaced raw D1 markdown dumps with intent-, count-, and language-aware fallback generation (`fallbackResponder.ts`) across `Q6`, `Q11`, `Q12`, and `Q17`.
- [x] Replaced fixed wall-clock stream timers with resettable inactivity timers (`workersAi.ts`, `externalText.ts`, `groq.ts`), enabled default `enable_thinking: false` for `@cf/zai-org/glm-4.7-flash` (`25.6s` -> `1,964 ms` TTFT on `Q18` fallback), bounded `28,000 ms` total / `10,000 ms` pre-fallback failover, and guarded Workers AI token reconciliation against under-reported SSE `usage`.
- [x] Removed silent DB fallback bypasses in `usage.ts` (`workers_ai_neuron_accounting_unavailable`, `409 workers_ai_schema_missing` on `adminInference.ts` `PUT /settings`), enforced `9,000` daily neuron ceiling atomically, and verified concurrent/abort accounting.
- [x] Probed live `gemini-3.8-flash` (observed `503 UNAVAILABLE` and `98,067 ms` OpenAI-compat stall); retained `GEMINI_FREE_TIER_VERIFIED="false"` gate in `wrangler.toml` and `scripts/cicd_policy.py`.
- [x] Hardened CI/CD old->new transition (`LEGACY_TRANSITION_VARS`, `expected_worker_contracts()`, `[ai]\nbinding = AI` check in `cicd.py`), verified pre-0005 -> `0005` SQLite migration compatibility, and documented Report 55 (`202/202` automated tests passed; `21/21` HTTP 200 live eval with `0` interruptions).
- [ ] Owner audits Cloudflare `CLOUDFLARE_API_TOKEN` `Workers AI: Edit` scope, runs remote D1 backup & `0005` migration (`npx wrangler d1 migrations apply ayushlm-production --remote`), reviews & merges PR #33 manually, and later verifies `gemini-3.8-flash` quota before flipping `GEMINI_FREE_TIER_VERIFIED="true"`.

## Adaptive Glass Embedded Experience checkpoint — 2026-12-01

- [x] Added canonical theme normalization (`dark`, `light`, `neural`/`green`, `matrix`, `times`/`newspaper`, `doom`, `batman`, `system`) in `apps/web/src/utils/embed.ts` and reactive `embedPalette` resolution (`dark`, `light`, `green`, `red`, `times`) in `ThemeContext.tsx`.
- [x] Parameterized all embedded CSS tokens across the 5 shared visual palettes in `apps/web/src/index.css` (shared green for `neural`/`doom`, shared crimson-on-black for `matrix`/`batman`, warm cream newsprint `#f4efe4` with editorial charcoal accents for `times`/`newspaper`), plus `MessageItem.tsx` light/cream code-block contrast (`useOptionalTheme()`).
- [x] Updated `EmbedGlassBackground.tsx`, `AmbientParticles.tsx`, and `VoiceOrb.tsx` (`variant="cyan-glass" | "adaptive-glass"`) so waves, particles, orb sphere, and waveform automatically follow all 5 palettes without interrupting active SSE or Live Voice sessions.
- [x] Updated `docs/developers/embedding.md`, expanded regression tests (`190 / 190` automated tests passed; `0` prod audit vulnerabilities), and captured desktop + mobile screenshots across all 7 themes in `plan-docs/screenshots/embed/themes/`.
- [ ] Owner reviews and merges `feat/adaptive-glass-embed` -> `main`.

## Cyan Glass Embedded Experience checkpoint — 2026-12-01

- [x] Applied scoped Cyan Glass dark (`#050D10`, `#0D191D`, `#78B8C0`) and matching pearl-cyan light palettes exclusively to `.chat-shell-embed` in `apps/web/src/index.css`.
- [x] Wrapped `/embed` in a single `.embed-glass-frame` rounded outer container with flowing SVG translucent cyan wave curves (`EmbedGlassBackground.tsx`) and sparse cyan ambient particles (`AmbientParticles.tsx`).
- [x] Removed the embedded `ChatHeader` navbar cleanly, moving `Appearance settings` and `Open Full AyushLM` to unobtrusive secondary actions beside `Public Scope` in `Composer.tsx` and retaining `New chat` discreetly in-frame when conversation messages exist.
- [x] Restyled `VoiceOrb` (`variant="cyan-glass"`) with a translucent cyan glass sphere and centered waveform visualization, integrated idle manual voice-start ("Tap to start voice") without bypassing explicit `VoicePermissionModal` consent, and verified all 189 unit tests + 14/14 cross-origin Playwright viewports.
- [ ] Owner reviews and merges `feat/embed-cyan-glass` -> `main`.

## Embedded Integrated Voice checkpoint — 2026-12-01

- [x] Added Blue Glass arrival voice permission dialog (`VoicePermissionModal`) with `Enable Voice` and `Continue with Text`, explicit pre-mic consent, and `sessionStorage` decline persistence.
- [x] Added server-controlled one-time Gemini Live spoken introduction (`{ type: 'intro' }` -> `EMBED_VOICE_INTRODUCTION_TEXT`) played once per visitor session after consent.
- [x] Integrated reactive `VoiceOrb` inline inside `/embed` above the accessible text `Composer` (retaining logo, welcome heading, suggested questions, Mute/Captions/End Voice controls, and compact dock when messages exist), with mutual typed/spoken interruption coordination.
- [x] Hardened voice startup cancellation (`sessionGenRef` across `getVoiceStatus`/`getUserMedia`), stale WebSocket isolation, AudioContext gesture unlock (`preparePlayback()`), playback-verified intro completion, and delayed interrupted-turn audio suppression across typed SSE completion.
- [ ] Owner reviews and merges `feat/embed-integrated-voice` -> `main` and verifies live `/embed` after automatic Cloudflare deployment.

## Embedded Chat & Live Voice checkpoint — 2026-12-01

- [x] Added `/embed` route reusing existing Blue Glass / Pearl Glass chat UI, SSE streaming, Markdown, welcome suggestions, ambient particles, appearance settings, and native **AyushLM Live** voice (`gemini-3.8-live`), removing sidebar, history navigation, Owner Login, Owner Mode controls, Studio navigation, and version/model badges.
- [x] Enforced server-boundary public-only isolation on `/v1/public/chat/completions`, `/v1/public/voice/status`, and `/v1/public/voice/ws` (Pages Proxy strips `Cookie`/`Authorization`; Gateway `authMiddleware` ignores owner/API credentials and forces `public:read` + `20 RPM` rate limit).
- [x] Added Cloudflare Pages document header middleware (`apps/web/functions/_middleware.ts`, `apps/web/public/_routes.json`) restricting `/embed` framing to `https://www.ayushcmd.me` and `https://ayushcmd.me` with `Permissions-Policy: microphone=(self)`, while protecting `/`, `/login`, `/studio/*`, and unexpected paths with `frame-ancestors 'none'` and `X-Frame-Options: DENY`.
- [x] Added validated `?theme=dark|light|system` and `postMessage` (`ayushlm:theme`) synchronization, in-memory conversation isolation, and graceful microphone denial fallback to Full AyushLM.
- [x] Authored `docs/developers/embedding.md`, updated `README.md` and `CHANGELOG.md`, added regression tests (`embed_security.test.ts`, `embed_mode.test.tsx`), and verified cross-origin Playwright iframe matrix (`scripts/verify_embed_mode.mjs`).
- [ ] Owner reviews and manually merges PR (`feat/embedded-chat-mode` -> `main`), then verifies deployed `https://ayushlm.pages.dev/embed` headers and behavior after automatic Cloudflare CI/CD.

## Automatic Cloudflare CI/CD checkpoint — 2026-11-30

- [x] Implemented exact-SHA, main-only CI-gated deployment workflow with cumulative Worker/Pages change detection, approved configuration checks, one shared deployment slot, bounded production smoke and tested recovery logic. See `plan-docs/53-automatic-cloudflare-cicd.md`.
- [ ] Owner configures the protected GitHub `production` environment and Cloudflare deployment secrets, then merges the CI/CD PR.
- [ ] Observe a successful actual automatic deployment and verify its SHA, target versions, smoke result and evidence artifact before marking automatic CD operational.

## V2.0 final deployment checkpoint — 2026-11-30

- [x] PR #25 owner-merged into `main` at `fe2dfb0`; post-merge CI passed.
- [x] Local gateway 110/110, web 28/28 and Python 15/15 tests; both TypeScript checks and production build passed.
- [x] Pages `b6c5318f` and Worker `add1af1c` deployed. Production voice and Gemini fallback configuration restored from the previous approved Worker version and made durable in `wrangler.toml`.
- [x] Public identity, V2 version/model answers, SSE, API identifier, auth boundaries, voice session UI, responsive voice scrolling, composer, settings and preview-auth Studio shell verified on production. Evidence: `plan-docs/v2-final-production-acceptance.md`.
- [ ] Owner physical-device microphone/mobile and real authenticated Studio acceptance.
- [ ] Owner manually publishes GitHub release `v2.0.0`, then closes Issue #10.
> **Overall Progress:** V1.0 Complete (`49/49` tasks = 100.0%); V1.5 Complete (`5/5` tasks = 100.0%)  

---

## 1. Executive Status Summary

| Phase | Description | Status | Completed / Total Tasks |
| :--- | :--- | :---: | :---: |
| **Phase 0** | Environment and Project Foundation | **COMPLETED** | 9 / 9 |
| **Phase 1** | Local LLM Foundation & Runtime Tuning | **COMPLETED** | 5 / 5 |
| **Phase 2** | Personal Knowledge Engine, Hybrid Sync & D1 Database | **COMPLETED** | 6 / 6 |
| **Phase 3** | Centralized API Gateway, Auth, Cryptography & Developer Infra | **COMPLETED** | 7 / 7 |
| **Phase 4** | Frontend Application & Studio UI (React / Vite) | **COMPLETED** | 6 / 6 |
| **Phase 5** | Hybrid Intelligence, Guardrails & Production Evaluation | **COMPLETED** | 5 / 5 |
| **Phase 6** | Groq-Only Cloud Production & Free-Tier Cloudflare Infrastructure | **COMPLETED** | 6 / 6 |
| **Phase 7** | Production Release, Multi-Site Integration, CI/CD & V1.0 Release | **COMPLETED** | 5 / 5 |
| **V1.5** | Post-V1.0 Enhancements (Branding, Speed, Quality) | **VERIFIED** | 5 / 5 |
| **TOTAL** | **V1.0 + V1.5 Lifecycle** | **100.0%** | **54 / 54** |

---

## 2. Phase 0 Detailed Tasks (Completed)
- [x] **Task 0.1: Verify local software versions** (Git 2.45, Python 3.14, Node 24, npm 11, Ollama 0.40).
- [x] **Task 0.2: Verify Ollama base model download** (`qwen3:0.6b`, 751.63M parameters, Q4_K_M).
- [x] **Task 0.3: Verify Cloudflare CLI OAuth authentication** (`wrangler whoami`, `ayushcmd08@gmail.com`).
- [x] **Task 0.4: Verify GitHub remote repository state** (`ayushcmd/AyushLM`).
- [x] **Task 0.5: Create comprehensive `.gitignore`** (Zero secrets or private files).
- [x] **Task 0.6: Create persistent `AGENTS.md` and workspace rules** (`.agents/rules.md`).
- [x] **Task 0.7: Establish `plan-docs/` living architecture and `study-lm/` curriculum**.
- [x] **Task 0.8: Create initial foundation commit directly on `main` and push to remote** (Commit `13c5057`).
- [x] **Task 0.9: Branch `feat/local-inference` for Phase 1 work** (Merged into `main` via PR #1).

---

## 3. Phase 1 Detailed Tasks (Completed)
- [x] **Task 1.1: Create custom `ayushlm-v1` Modelfile and build in Ollama**  
  *Acceptance Criteria:* `ayushlm-v1` created in Ollama with system prompt and parameters ($T=0.3$, context=2048).  
  *Evidence:* Built with ID `413cd1407a8d` (522 MB); verified via `ollama list`.
- [x] **Task 1.2: Verify runtime-level thinking controls (`think: false`)**  
  *Acceptance Criteria:* API calls pass `"think": false` and suppress `<think>` tokens.  
  *Evidence:* Verified in `labs/chat.py` and `labs/evaluation/evaluate.py`.
- [x] **Task 1.3: Latency & token throughput benchmarking**  
  *Acceptance Criteria:* Measure cold vs warm latency, streaming TTFT, and TPS on local hardware.  
  *Evidence:* Benchmarked via `labs/evaluation/benchmark.py`: TTFT = 180ms, generation throughput = 36.12 TPS, warm latency = 1.458s.
- [x] **Task 1.4: Build baseline evaluation prompt set (30 test cases) and evaluate**  
  *Acceptance Criteria:* 30 prompts across 7 categories executed against Base Qwen3 and AyushLM Grounded.  
  *Evidence:* Grounded evaluation passed 70.0% (vs 20.0% on Base Qwen3), hallucinations dropped to 3.33%, 100% authorization correctness. Exported to `plan-docs/evaluation/eval_grounded.json`.
- [x] **Task 1.5: Expand study curriculum chapters and author Phase 1 evaluation report**  
  *Acceptance Criteria:* Chapters on model inference, evaluation, performance engineering, and AI security authored. Evaluation report created.  
  *Evidence:* Authored `study-lm/06-model-inference`, `study-lm/15-authentication-and-security`, `study-lm/17-testing-and-evaluation`, `study-lm/25-production-engineering`, and `plan-docs/14-phase-1-evaluation-report.md`.

---

## 4. Phase 2 Detailed Tasks (Completed)
- [x] **Task 2.1: Protect Owner Knowledge Datasets & Credential Safety Scan**  
  *Acceptance Criteria:* Exclude `ayush_datasets/` from Git in `.gitignore`; verify zero tracked files; scan 4 Markdown datasets (~41.3 KB) for sensitive credentials.  
  *Evidence:* `.gitignore` updated; `git check-ignore -v ayush_datasets/identity.md` verified; safety scan reported 0 secrets detected.
- [x] **Task 2.2: Establish npm Workspaces & TypeScript Gateway Tooling**  
  *Acceptance Criteria:* Monorepo root `package.json`, `apps/gateway` with Hono, Zod, Wrangler, Vitest, TypeScript, and Dependency Register.  
  *Evidence:* Monorepo initialized; `15-dependency-register.md` authored; `tsc --noEmit` and Vitest test runner verified.
- [x] **Task 2.3: Cloudflare D1 Relational Schema & Migrations**  
  *Acceptance Criteria:* D1 migration `0001_initial_knowledge_schema.sql` applied locally with 7 core tables, foreign keys, and indexes.  
  *Evidence:* 28 SQL commands executed; verified 8 tables in local D1 SQLite.
- [x] **Task 2.4: Heading-Aware Markdown Parser & Hybrid Synchronization Engine**  
  *Acceptance Criteria:* Parser extracting H1/H2/H3 hierarchy and intact tables; sync engine computing SHA-256 hashes, versioning, and conflict tracking.  
  *Evidence:* Parsed and ingested all 4 owner documents into local D1: 99 active public records, 699 indexed tags, 1,160 multilingual aliases. Idempotent re-run verified (0 added, 99 unchanged).
- [x] **Task 2.5: Multilingual Retrieval Engine & Deterministic Abstention Pipeline**  
  *Acceptance Criteria:* Implement NFKC normalization, phonetic/Devanagari alias matching, Topical Discrimination Filtering, and sub-millisecond deterministic abstention for personal queries.  
  *Evidence:* Implemented in `apps/gateway/src/retrieval/`; verified in `tests/retrieval.test.ts` (15/15 Vitest tests passed) and 15/15 Python unit tests passed.
- [x] **Task 2.6: Dual-Suite Evaluation, Benchmarking & Curriculum Expansion**  
  *Acceptance Criteria:* Preserved Suite A (70.0% pass rate); benchmarked Suite B personalized suite (84.0% pass rate, 0.00% hallucination rate); authored curriculum chapters and ADRs.  
  *Evidence:* `plan-docs/16-phase-2-evaluation-report.md`, `study-lm/14-databases-and-sql`, `study-lm/21-cloudflare-infrastructure`, `study-lm/11-javascript-and-typescript`, `study-lm/08-prompt-engineering`, expanded `study-lm/09-rag-and-retrieval`, and authored ADR-003 and ADR-004. Merged via PR #2 (`d1f6dcd`).

---

## 5. Phase 3 Detailed Tasks (Completed)
- [x] **Task 3.1: Single-Owner Edge Authentication Architecture**  
  *Acceptance Criteria:* Implement PBKDF2 (100,000 iterations) owner verification, 256-bit CSPRNG session tokens hashed with SHA-256 in D1 `owner_sessions`, secure HTTP-only cookies (`POST /auth/login`, `POST /auth/logout`, `GET /auth/session`), and zero public user registration.  
  *Evidence:* Implemented in `apps/gateway/src/auth/owner.ts` and `apps/gateway/src/routes/auth.ts`; migration `0002_add_owner_sessions_and_rate_limits.sql` applied locally; tested in `tests/auth.test.ts` (7/7 passed); ADR-007 accepted.
- [x] **Task 3.2: Structured API Key Lifecycle Management & Cryptographic Hashing**  
  *Acceptance Criteria:* Structured keys (`aylm_<env>_<keyId>_<secret>`), $O(1)$ prefix B-Tree indexing, SHA-256 secret hashing at rest, one-time disclosure, `timingSafeEqual` constant-time verification, revocation, and atomic rotation.  
  *Evidence:* Implemented in `apps/gateway/src/auth/keys.ts` and `apps/gateway/src/routes/adminKeys.ts`; tested in `tests/keys.test.ts` (6/6 passed); ADR-008 accepted.
- [x] **Task 3.3: Granular Scope Authorization & Context Protection**  
  *Acceptance Criteria:* Middleware enforcing `public:read`, `private:read`, and `admin:write` scopes; SQL-level query filtering; deterministic abstention on unauthorized private queries.  
  *Evidence:* Implemented in `apps/gateway/src/middleware/scopes.ts` and `auth.ts`; tested in `tests/auth.test.ts` and `chat_api.test.ts`; ADR-009 accepted.
- [x] **Task 3.4: Atomic Sliding-Window Rate Limiting in SQLite/D1**  
  *Acceptance Criteria:* Sliding-window event counting in `rate_limit_events` table; RFC 6585 compliance (`HTTP 429 Too Many Requests`, `Retry-After`, `X-RateLimit-*` headers); differentiated limits for public IP (20/min), API keys (60/min), and owner (120/min).  
  *Evidence:* Implemented in `apps/gateway/src/middleware/rateLimit.ts`; tested in `tests/ratelimit.test.ts` (5/5 passed); ADR-010 accepted.
- [x] **Task 3.5: OpenAI-Compatible Chat Gateway & Real-Time SSE Streaming**  
  *Acceptance Criteria:* `GET /v1/models`, `POST /v1/chat/completions` (JSON and `text/event-stream` SSE streaming), `POST /v1/public/chat`, `POST /v1/owner/chat`, `InferenceProvider` abstraction with `OllamaProvider`, and client `AbortSignal` cancellation.  
  *Evidence:* Implemented in `apps/gateway/src/routes/chat.ts` and `src/inference/`; tested in `tests/chat_api.test.ts` (6/6 passed); verified streaming delta chunks with `data: [DONE]`.
- [x] **Task 3.6: Administrative Knowledge, Telemetry & Developer Documentation**  
  *Acceptance Criteria:* CRUD knowledge endpoints (`/v1/admin/knowledge`), request logging (`request_logs`), analytics overview (`/v1/admin/analytics`), and comprehensive integration guide with cURL, PowerShell, Python, JavaScript, and OpenAI SDK examples.  
  *Evidence:* Implemented in `adminKnowledge.ts`, `adminAnalytics.ts`, `telemetry.ts`; authored `plan-docs/18-api-integration-guide.md`.
- [x] **Task 3.7: Empirical Latency Profiling, Architectural ADRs & Curriculum Expansion**  
  *Acceptance Criteria:* Millisecond stage-by-stage latency diagnosis (identifying Qwen3 thinking tokens as root cause); author ADRs 005-010; author study chapters 12, 13, 16, 18, 20; update GLOSSARY and QUESTIONS.  
  *Evidence:* Authored `labs/evaluation/profile_latency.py`, `plan-docs/17-latency-profiling-report.md`, ADRs 005–010, `study-lm/12-networking-and-http`, `study-lm/13-backend-and-api-engineering`, `study-lm/16-applied-cryptography`, `study-lm/18-rate-limiting-and-distributed-systems`, `study-lm/20-browser-storage`, updated `GLOSSARY.md`, `QUESTIONS.md`, and `LEARNING-ROADMAP.md`.

---

## 6. Phase 4 Detailed Tasks (Completed)
- [x] **Task 4.1: Canonical Frontend Scaffolding & Graphite Glass Design System (ADR-011)**  
  *Acceptance Criteria:* Scaffold unified Vite + React 19 application in `apps/web` with Tailwind CSS, Lucide icons, monochromatic Graphite Glass theme, and dark/light/system theme provider.  
  *Evidence:* Formulated ADR-011; created `apps/web` with full configuration; gzipped production bundle is 98 kB; verified 0 TypeScript errors.
- [x] **Task 4.2: ChatGPT-Inspired Personal Chat UI & Markdown Rendering**  
  *Acceptance Criteria:* Responsive chat interface with 4 verified topic starters, auto-resizing composer pill, real-time Web Streams SSE streaming, citations extraction, code block copy, and regeneration actions.  
  *Evidence:* Implemented in `apps/web/src/components/chat/`; verified SSE streaming via `api/client.ts` with instant JSON abstention fallback and `AbortController` cancellation.
- [x] **Task 4.3: Local IndexedDB Conversation Storage & Namespace Isolation**  
  *Acceptance Criteria:* Asynchronous transactional storage (`ayushlm_chat_v1`) isolating guest and owner namespaces, ephemeral temporary chat mode, cascading deletion, and full JSON/Markdown backup export/import.  
  *Evidence:* Implemented in `apps/web/src/storage/db.ts`; verified with 4/4 passing unit tests in `apps/web/tests/storage.test.ts`.
- [x] **Task 4.4: Single-Owner Authentication & Session Lifecycle**  
  *Acceptance Criteria:* Single-owner branded login modal with secure PBKDF2 password authentication, session cookie management, and protected `/studio` route hierarchy.  
  *Evidence:* Implemented in `apps/web/src/context/AuthContext.tsx` and `components/auth/LoginPage.tsx`; verified timing-safe verification on gateway.
- [x] **Task 4.5: AyushLM Studio Administration & Management Views**  
  *Acceptance Criteria:* Complete suite of 9 administrative views: Overview, Knowledge CRUD (with default-private guardrails), Datasets & Content-Hash Sync, API Keys (with 1-time secret disclosure), Playground tester, Analytics telemetry, Evaluations, System status, and Settings.  
  *Evidence:* Implemented in `apps/web/src/components/studio/`; all tabs operational and connected to gateway endpoints.
- [x] **Task 4.6: Automated Visual Verification with Playwright (15 High-DPI Screenshots)**  
  *Acceptance Criteria:* Playwright Chromium visual test harness capturing 15 high-DPI screenshots across desktop (1440×900) and mobile (375×812) viewports.  
  *Evidence:* Authored and executed `scripts/capture_screenshots.mjs`; captured 15 verified PNGs in `plan-docs/screenshots/` (`01_splash_screen.png` through `15_studio_system.png`).

---

## 7. Phase 5 Detailed Tasks (Completed)
- [x] **Task 5.1: Reproduce & resolve 9+1 manual failures + execute 60-case Suite B & 16-scenario Suite C live gateway evaluation**  
  *Evidence:* Separated `AyushLM V1.0` assistant vs `Ayush Raj` identity (`config.ts`, `intent.ts`), built bounded conversation state & rewriter (`context.ts`), added live D1 Route B fact/table parsers (`directAnswer.ts`), and passed `60/60` (`100%`, MRR `0.9674`, mean `2.2711s`) in `Suite B`, `16/16` scenarios (`62/62` turns) in `Suite C`, while preserving historical `Suite A` (`21/30` = `70.0%`).
- [x] **Task 5.2: Harden gateway/frontend security & execute adversarial + D1 concurrency tests (`Suite E`)**  
  *Evidence:* Implemented SHA-256 `timingSafeEqual` checks (`owner.ts`), salted PBKDF2 + fail-closed prod auth, 5-attempt login throttling + session fixation cleanup (`routes/auth.ts`), CSRF middleware (`csrf.ts`), atomic `DB.batch` key rotation (`adminKeys.ts`), prompt-injection routing & `StreamingResponseSanitizer`. Verified `7/7` adversarial zero-leak passes and `15`-thread `10 RPM` burst (`200=10`, `429=5`, `Retry-After=True`).
- [x] **Task 5.3: Evaluate multilingual accuracy across English, Hindi (Devanagari), Hinglish, and mixed script (`Suite D`)**  
  *Evidence:* Fixed Devanagari JS `\b` bug, mixed-script creator detection, and bilingual normalization (`normalizer.ts`); verified `24/24` (`100.0%`, `6/6` per language, `91.67%` LLM bypass, mean latency `0.6024s`).
- [x] **Task 5.4: Profile streaming TTFT, temperature (`T=0.1/0.2/0.3`), warm Ollama TPS, RAM, and live Chromium E2E**  
  *Evidence:* Measured `783 MB` active RAM at `num_ctx: 2048`, `31.89–34.27 tok/s` warm decode, `22.9–73.7ms` deterministic TTFT vs `1.34–1.62s` warm RAG TTFT (`phase5_temp_benchmark.json`), and fixed `db.deleteMessage()` IndexedDB orphan leakage caught during live browser E2E (`plan-docs/screenshots/phase5-desktop-persisted-chat.png`).
- [x] **Task 5.5: Author ADRs 012–017, Phase 5 Reports 19–24, Study Chapters 02/04/05, and pass full regression suites**  
  *Evidence:* Verified `tsc --noEmit`, Vitest (`39/39` gateway, `10/10` web), and Python `unittest` (`15/15`) = `64/64` automated tests passing alongside `study-lm/` curriculum updates.
- [x] **Phase 5B Milestone (Refinement): Intelligent Multi-Model Routing, Hosted Groq GPT-OSS Adapter & Natural Conversational Intelligence**  
  *Evidence:* Implemented `ProviderRegistry`, `GroqInferenceProvider`, fail-closed `privacyPolicy.ts`, atomic D1 `usage.ts` (Migration `0003`), single-hop `fallback.ts`, dynamic 38-record D1 `projectInventory.ts` + `conversationState.ts`, `responsePolicy.ts` Helpful Uncertainty, Owner `/v1/admin/inference`, and Studio UI controls. Verified `76/76` automated unit tests (`48/48` gateway + `13/13` web + `15/15` Python), `18/18` (`100.0%`) live `evaluate_phase5b.py`, `24/24` Suite D + `7/7` Suite E (`58/60` Suite B / `15/16` Suite C under Phase 5B uncertainty wording), `0` console/HTTP errors in live Chrome (`1280x800` & `390x844`), `ADR-018..022`, Reports `25–33`, and `study-lm/` Chapters `22`, `24`, `26–28`.

---

## 8. Phase 6 Detailed Tasks (Completed)
- [x] **Task 6.1: Transition V1.0 Active Runtime to Groq-Only & Retire Qwen/Cloud Run (ADR-023, ADR-024)**  
  *Evidence:* Set `OLLAMA_ENABLED=false`, migration `0004_groq_only_production_policy.sql` (`ollama_enabled=0`), updated `inferenceConfig.ts`, `fallback.ts` (no alternate retry on shared auth/429/network errors), `router.ts`, `chat.ts` (zero `OllamaProvider` registration), `identity/config.ts`, `StudioSystem.tsx`, and `SettingsModal.tsx`. Preserved Phase 1–5 historical baselines cleanly.
- [x] **Task 6.2: Provision Remote D1 Database, Migrations & Clean Idempotent Sync**  
  *Evidence:* Provisioned `ayushlm-production` (`a6242e92-afa1-4255-9e71-4b3f56e404c5`, APAC/`SIN`), applied migrations `0001`–`0004`, updated `ingestion/cli.ts` (`--remote`, transaction-free batching), synced `4` approved datasets (`99` public records, `699` tags, `1,160` aliases; `1,962` queries in `61.51 ms`; idempotency check `0 added / 0 updated / 99 unchanged`). Fixed FK bootstrap in `adminKnowledge.ts`.
- [x] **Task 6.3: Deploy Edge API Gateway Worker & Configure Production Secrets**  
  *Evidence:* Deployed `ayushlm-api` (`https://ayushlm-api.ayushcmd08.workers.dev`, `10 ms` startup, `106.78 KiB` gzip), uploaded encrypted Wrangler Secrets (`GROQ_API_KEY`, `OWNER_PASSWORD_SALT`, `OWNER_PASSWORD_HASH`), enforced `ALLOWED_ORIGINS` CORS allowlist, and verified live `PBKDF2` login (`100k` iterations SHA-512) cleanly within Workers Free `10 ms` CPU bounds.
- [x] **Task 6.4: Deploy Cloudflare Pages SPA & Same-Origin Service Binding Proxy (ADR-026)**  
  *Evidence:* Implemented `apps/web/functions/api/[[path]].ts` + `apps/web/wrangler.toml` (`AYUSHLM_API -> ayushlm-api`, `/health`, `/auth/*`, `/v1/*` allowlist, `X-Forwarded-Host` CSRF continuity, `Cache-Control: no-store` on `/auth/` & SSE), deployed `https://ayushlm.pages.dev` cleanly at `$0.00/month`.
- [x] **Task 6.5: Live Production E2E, Canary Privacy Audit & Automated Test Verification**  
  *Evidence:* Passed **83 / 83** automated tests (`53` Gateway Vitest incl. `phase6_cloudflare.test.ts`, `15` Web Vitest incl. `phase6_proxy_ui.test.tsx`, `15` Python `unittest`), **18 / 18 (100.0%)** live `evaluate_phase5b.py` on `https://ayushlm.pages.dev/api` (`1,996.8 ms` median), canary private isolation (`0` Groq traffic + Privacy Boundary Notice), Developer API streaming, and clean live Chromium desktop (`1280x800`) + mobile (`390x844`) E2E (`0` console/HTTP errors, `phase6-prod-*.png`).
- [x] **Task 6.6: Phase 6 Architecture Reports, ADRs & Curriculum Expansion**  
  *Evidence:* Authored ADRs `023`–`027` (updating ADR-016 status), Reports `34`–`42`, updated living governance `plan-docs/`, and expanded `study-lm/` Chapter `21` + authored Chapters `29` and `30` with updated Glossary, Questions, Roadmap, and Learning Log.
- [x] **Interim Milestone: Production Owner Password Security Setup Tool & Studio Overview Count Resolution**  
  *Evidence:* Built `scripts/setup_owner_password.cjs` (masked raw-mode input, PBKDF2-HMAC-SHA512 100k iters 64-byte key, child process `stdin` piping to Wrangler Secrets, automatic D1 session invalidation), authored `apps/gateway/tests/auth.test.ts` test case (`54/54` passing), corrected `GET /v1/admin/knowledge` and `StudioOverview.tsx` to display true total ($99$) records, built and redeployed `ayushlm-api` and `ayushlm.pages.dev`, authored Report 43, and verified **84 / 84** automated unit tests passing.

---

## 9. Phase 7 Detailed Tasks (Production Release, Multi-Site Integration, CI/CD & V1.0 Release)
- [x] **Task 7.1: Production Acceptance & Owner Verification**  
  *Acceptance Criteria:* Personally verified production owner login at `https://ayushlm.pages.dev/studio` with permanent password; confirmed true total knowledge count ($99$ public records); verified live public chat and Groq GPT-OSS generative synthesis.  
  *Evidence:* Verified by Ayush Raj on `https://ayushlm.pages.dev/studio`; PR #9 merged into `main` (`4d9fe0e`); Studio Overview correctly displays $99$ records ($99$ public, $0$ private).
- [x] **Task 7.2: Reusable External Website Integration Suite & Secure Proxy Hardening**  
  *Acceptance Criteria:* Zero-dependency embeddable conversational widget (`ayushlm-widget.js`), interactive showcase (`index.html`), Express/Node.js backend proxy with rate-limiting abuse protection, Python standard-library client, and Cloudflare Worker serverless forwarder. Strictly enforces server-side credential storage, strips client-side `apiKey`/`data-api-key`, and adds regression tests (`widget_security.test.ts`).  
  *Evidence:* Built in `integrations/widget/` and `integrations/examples/`; verified Python compilation, zero-dependency widget SSE streaming, and 5 widget security regression tests passing. Authored Report 44.
- [x] **Task 7.3: Developer API Contract & OpenAPI 3.1.0 Specification**  
  *Acceptance Criteria:* Formal OpenAPI 3.1.0 specification defining `/health`, `/v1/models`, `/v1/chat/completions`, and `/v1/public/chat`; comprehensive 25-section developer integration guide with error contracts and code examples.  
  *Evidence:* Authored `docs/developers/openapi.yaml` and `docs/developers/README.md`. Authored Report 45.
- [x] **Task 7.4: CI/CD Pipeline & Pages Functions Regression Prevention**  
  *Acceptance Criteria:* GitHub Actions CI workflow (`.github/workflows/ci.yml`) and controlled CD workflow (`deploy.yml`) with mandatory working directory enforcement (`--workspace=apps/web`) and post-deployment smoke probing (anti-405 checks).  
  *Evidence:* Implemented workflows in `.github/workflows/`; authored Report 46 detailing root cause and 4-layer prevention architecture.
- [x] **Task 7.5: Official AyushLM V1.0 Release Candidate & Documentation Handoff**  
  *Acceptance Criteria:* Full regression test pass (89/89 tests); production bundle built cleanly; living documentation updated (`README.md`, `CHANGELOG.md`, `PROGRESS.md`, `SESSION-HANDOFF.md`); operational runbooks and disaster recovery reports authored; PR #11 and PR #12 reviewed and merged by Ayush Raj; official `v1.0.0` release tag pushed.  
  *Evidence:* Merged PR #11 and PR #12 into `main`; tagged `v1.0.0`; all 49 lifecycle tasks completed (100.0%).

---

## 10. AyushLM V1.5 Enhancement Tasks

> **Tracking Issue:** [#13](https://github.com/ayushcmd/AyushLM/issues/13) (Related to #13)

- [x] **V1.5 Change 01: Official Logo Replacement**  
  *Acceptance Criteria:* Replace existing silver crystalline logo with owner-provided canonical blue glass A artwork across entire application (public chat sidebar, header, empty chat welcome card, assistant avatar, owner login, studio header/overview, and browser favicons). Preserve source artwork geometry, proportions, transparency, and visual quality without modification. Generate lossless WebP and multi-resolution favicons (`favicon.ico`, `16x16`, `32x32`, `48x48`, `apple-touch-icon.png`, PWA icons). Preserve existing UI colors, intro video, and splash timing without premature removal. Verify 89/89 tests pass and capture 7 actual visual review screenshots.  
  *Evidence:* Authoritative artwork placed at `asset/public/branding/ayushlm_logo.png` (753x784, 149.47 KB) and copied to `apps/web/public/branding/ayushlm_logo.png`. Generated lossless `logo.webp` (132.39 KB) and full favicon suite. Updated `apps/web/index.html` with favicons and OpenGraph/Twitter metadata, updated `ChatHeader.tsx`, `SettingsModal.tsx`, and `README.md`. Verified 89/89 automated unit tests passing, clean Vite production build (368.38 kB / 101.50 kB gzip), and captured 7 visual review screenshots (`v1.5_01` through `v1.5_07`) covering dark theme, light theme, mobile, active conversation avatar, owner login, studio overview, and favicon grid. Authored PR on `feat/v1.5-logo-refresh`.

- [x] **V1.5 Change 02: Shared Blue Glass & Pearl Glass Theme**  
  *Acceptance Criteria:* Shared translucent glass styling across chat, login, Studio, and settings. Responsive floating sidebar, translucent composer, high contrast Pearl Glass light mode, and Blue Glass dark mode. Preserves existing branding, suggestions, and functional components.  
  *Evidence:* Merged in PR #15 (`843e106`); verified in `apps/web/tests/v1_5_features.test.tsx` and 11 visual screenshots.

- [x] **V1.5 Change 03: Native Welcome-Screen Ambient Stardust Particles**  
  *Acceptance Criteria:* Canvas 2D ambient stardust particles around the logo on the welcome screen with mouse and touch dispersion, spring return physics, persistent Animated Background toggle in Settings, `prefers-reduced-motion` compliance, and `document.hidden` tab suspension.  
  *Evidence:* Merged in PR #16 (`27d9b94`); verified in `apps/web/tests/v1_5_features.test.tsx` (canvas mounts when enabled, absent when disabled, unmounts on active chat).

- [x] **V1.5 Change 04: Direct Startup & Video Asset Elimination**  
  *Acceptance Criteria:* Complete removal of introductory splash screen, animated branding videos (`intro.mp4`, `intro.webm`), 900 ms readiness timer, 260 ms fade transition, and 4-second safety timeout. Direct entry to chat on initial load.  
  *Evidence:* Merged in PR #17 (`c40ad0b`); removed 396,405 bytes (396.405 kB decimal / 387.11 KiB binary) unneeded video files from production bundle; verified direct route rendering without splash artifacts.

- [x] **V1.5 Change 05: Combined Verification, Performance Benchmarking & Release Readiness**  
  *Acceptance Criteria:* Execute 5-iteration time-to-usable benchmark; capture 11 visual acceptance screenshots across desktop and mobile; verify all four V1.5 features combined; verify 93/93 automated tests passing; synchronize documentation and author V1.5 release notes.  
  *Evidence:* Executed `scripts/verify_v1_5_release.mjs`; benchmarked 665.5 ms warm-cache median startup (mean 666.75 ms, 592–744 ms range) vs 3,955 ms cold; verified **93 / 93** automated tests passed (24 web Vitest, 54 gateway Vitest, 15 Python unit tests, 0 typecheck errors); captured all 11 visual screenshots in `plan-docs/screenshots/v1.5-release/`; authored final release readiness report. Merged in PR #18; awaiting owner release authorization.


## V2.0 lifecycle

- [x] Preserve published V1.5.0.
- [x] Phase 1 adapters, bounded orchestration, privacy/fallback/quota gates and Studio diagnostics.
- [x] Authenticated model discovery and local live Groq API-path verification.
- [x] Owner-confirmed Gemini Free tier and conservative quotas; approved 3.1 Flash-Lite completion/streaming activation locally.
- [x] Paired six-question evaluation and controlled fault/cancellation checks. No observed quality gain; optional collaboration remains off locally.
- [x] Acceptance regression suite 131/131, both TypeScript checks and production build. See v2-phase1-acceptance-report.md.
- [x] Phase 1 owner-approved Groq/Gemini scope complete. Groq/Gemini live review, synthesis, streaming and fallback passed; optional collaboration remains disabled by default.
- [x] Record OpenRouter activation as deferred work outside Phase 1 acceptance; retain its adapter and strict privacy controls.
- [x] Owner merge approval for PR #21 (`da4dbdb`); Phase 1 integrated on `main`.
- [x] Phase 2 Live Voice hardened and locally verified (`feat/v2.0-live-voice`, PR #22, `gemini-3.8-live`, 149/149 tests, local `wrangler dev` + D1 E2E verified).
- [x] Phase 3 controlled production deployment (`ayushlm-api` `63496e65-5ae9-4a98-a87d-98d251333f30`, `ayushlm.pages.dev` `4360a1bc` on `f68e079`) and production text/API/WebSocket acceptance verified; awaiting owner Studio/physical-device checks and manual `v2.0.0` GitHub release.

The historical V1.0 lifecycle remains 49 tasks.

- [x] V2 final identity and local responsive correction verified on fix/v2.0-final-identity-and-layout (153 tests, typechecks/build, 11 emulated viewports).
- [ ] Owner merge, controlled redeployment, authenticated Studio/physical-device acceptance, manual release and Issue #10 closure.

- [x] Nine Studio routes rendered under preview owner session at 1440×900 and 390×480 with bounded main area, zero horizontal overflow and no page exceptions. Long real-data tables await authenticated owner acceptance.
- [x] **Advanced Intelligence, 3-Provider Orchestration & Streaming Markdown Upgrade (`feat/advanced-intelligence-engine`):**
  *Unified Routing:* Google Gemini (`gemini-3.8-flash`) for general intelligence & reasoning, Groq (`openai/gpt-oss-120b`) for verified personal synthesis & analysis, Cloudflare Workers AI (`@cf/zai-org/glm-4.7-flash` via `[ai] binding = "AI"`, `10,000` free neurons/day with `9,000` headroom cap), and unchanged `gemini-3.8-live` voice.
  *Intelligence & UI Fixes:* Resolved all baseline failures (Q4 hiring evaluation, Q6/Q15 project ranking/counts without full catalog dump, Q7 follow-up continuity, Q8 platform provenance clarity, Q10/Q11 partial evidence handling, Q12 humor roasts, editorial note scrubbing, SSE heading-newline preservation, zero-dependency XSS-safe `MarkdownMessage` renderer, `/embed` mobile New Chat clearance, and 3-provider Studio telemetry).
  *Evidence:* Report [54-advanced-intelligence-and-three-provider-upgrade-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/54-advanced-intelligence-and-three-provider-upgrade-report.md), [ADR-028](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/decisions/028-three-provider-intelligence-and-workers-ai.md), [before-after-21q-comparison.json](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/evaluation/before-after-21q-comparison.json), [upgraded-desktop-markdown-table.png](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/upgraded-desktop-markdown-table.png). Pending Owner PR review, merge, and production Secret/Workers AI binding deployment.
