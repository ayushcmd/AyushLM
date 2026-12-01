# Learning Log — Chronological Study Record

## Entry 2026-12-01: Fail-closed free-tier accounting, resettable stream watchdogs, and Wrangler binding contracts

1. **Resettable Inactivity Watchdogs vs. Fixed Stream Timeouts:** Applying a fixed wall-clock timeout (`AbortController` set once at fetch start) to an SSE stream kills healthy long completions mid-sentence once `elapsed > timeout` (observed on Groq `Q18` at `8,127 ms` under a `8,000 ms` multi-candidate cap and previously on GLM at `35s`). Using a tight initial connection/TTFT deadline (`10,000 ms`) while resetting an inactivity watchdog (`15,000 ms`) on every received byte fails hung upstreams fast without interrupting active streams.
2. **Reasoning Budget & Under-Reported SSE Usage Safeguards on Workers AI:** Reasoning models with `default_enabled: true` (`@cf/zai-org/glm-4.7-flash`) can burn >25s and most `max_tokens` inside hidden chain-of-thought before emitting visible text; passing `chat_template_kwargs: { enable_thinking: false }` for standard fallback calls cut live Q18 TTFT from `25,583 ms` to `1,964 ms`. Furthermore, reconciling `workers_ai` neurons using `Math.max(reportedOut, Math.ceil(chars / 4))` and refusing reservation refunds when `usage` is under-reported (`completion_tokens: 1`) prevents accidental free-tier credit backflows.
3. **Fail-Closed Quota Schema Checks & Legacy CI/CD Transitions:** Compatibility `catch` blocks around SQL `neurons_used` queries silently degrade paid/free-tier billing protection into token-only mode; paid/neuron-capped providers must fail closed when migration columns are absent. Similarly, automated CD must verify previous deployed Workers against their own git baseline contract (`LEGACY_TRANSITION_VARS`) while validating new deployments strictly against post-upgrade vars and Wrangler's exact `[ai]\nbinding = AI` TOML representation.

## Entry 2026-12-01: Multi-theme cross-origin embed normalization and optional context consumers

1. **Identifier Normalization vs. Visual Palette Coupling:** Decoupling external theme identifiers (`dark`, `light`, `neural`/`green`, `matrix`, `times`/`newspaper`, `doom`, `batman`, `system`) from shared CSS visual palettes (`dark`, `light`, `green`, `red`, `times`) keeps cross-origin `postMessage` allowlists strict while eliminating duplicated styles and guaranteeing instant hot-swapping via CSS custom properties without tearing down WebSocket audio or SSE state.
2. **Optional Theme Context Pattern:** Providing `useOptionalTheme()` alongside `useTheme()` keeps leaf UI components (`MessageItem`) theme-reactive inside `<ThemeProvider>` without breaking isolated component unit tests (`chat_security.test.tsx`, `multi_provider_ui.test.tsx`).

---

## Entry 2026-12-01: Scoped Cyan Glass embedded theming and Tailwind CSS variable pitfalls

1. **CSS Custom Property Scoping Across Surfaces:** Scoping `.chat-shell-embed` and `html:not(.dark) .chat-shell-embed` CSS variables on the embedded root wrapper cleanly swaps an entire visual palette (surfaces, borders, focus rings, send gradients, modals) while leaving the standalone `:root` Blue Glass and Pearl Glass tokens 100% untouched.
2. **Tailwind Alpha Modifiers on Hex Custom Properties:** Tailwind arbitrary color utilities such as `text-[var(--text-primary)]/95` cannot apply alpha opacity channels when `--text-primary` stores a hex literal (`#0f2328`), causing invalid color rules and fallback contrast failures in light theme. Always use `text-[var(--text-primary)]` paired with standard `opacity-*` classes (or RGB channel variables) for predictable light/dark legibility.

---

## Entry 2026-12-01: Unified inline voice/text coordination and server-gated spoken introductions

1. **Server-Controlled Native Voice Introductions:** Keeping arbitrary client `text` injection disabled on public Gemini Live sessions while accepting a single idempotent `{ type: 'intro' }` control signal (`introTriggered = true`) lets the gateway trigger a fixed, verbatim spoken greeting cleanly without opening prompt-injection risk.
2. **Bidirectional Voice/Text Turn Arbitration:** Keeping a voice WebSocket connected alongside an active text composer requires pausing outbound mic PCM forwarding during SSE text streaming, clearing any queued `AudioBufferSourceNode` playback (`clearPlaybackQueue()`) when a typed question submits, and aborting active text streams if voice resumes.

---

## Entry 2026-12-01: Secure cross-origin iframe embedding, CSP frame-ancestors, and boundary isolation

1. **Server-Boundary Privilege Isolation vs. UI Hiding:** Hiding login/Studio controls in client React state is insufficient if the embedded app shares an origin (`ayushlm.pages.dev`) where an authenticated owner holds an `HttpOnly` session cookie. Enforcing public-only scope requires stripping `Cookie`/`Authorization` at the Pages Proxy (`/api/v1/public/chat/completions`, `/api/v1/public/voice/*`), forcing `public` caller context inside Gateway `authMiddleware` before rate limiting, and setting `credentials: 'omit'` on the client.
2. **Document Framing Control (`frame-ancestors` vs `X-Frame-Options`):** Standalone, `/login`, and `/studio/*` routes must return `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY`, whereas `/embed` omits `X-Frame-Options` and sets `frame-ancestors https://www.ayushcmd.me https://ayushcmd.me` plus `Permissions-Policy: microphone=(self)` so delegated `<iframe allow="microphone">` capture works across approved origins without exposing privileged routes to clickjacking or wildcard framing.
3. **Validated Cross-Origin `postMessage` & Ephemeral Storage:** Dynamic theme sync validates exact approved `event.origin`, `event.source === window.parent`, and strict payload schema (`{ type: 'ayushlm:theme', theme }`). Embedded chat avoids IndexedDB (`ayushlm_chat_v1`) so third-party iframe storage blocking cannot crash the app and owner/guest history never leaks into the frame.

---

## Entry 2026-11-30: CI-gated edge deployment and cumulative change detection

GitHub `workflow_run` can start deployment only after a successful main-push CI run. The deployment job must still verify the run's head SHA, check out that exact commit and reject it if main advanced while it waited for the shared production slot. Per-target GitHub Deployment statuses form a durable successful-SHA ledger; diffing each target from its own last successful SHA includes skipped commits and failed attempts. Cloudflare Worker rollback uses a version ID; Pages rollback uses the production deployment API. Recovery restores Pages before Worker so a failed Pages rollback does not deliberately create an incompatible pair. These failure paths were exercised with controlled mocks; live rollback remains untested.

---

> **Log Purpose:** Permanent record of every concept, technology, and experiment mastered during AyushLM development.

---

## Entry 2026-11-30: Durable Cloudflare Worker production bindings

Wrangler deployment replaces variables omitted from `wrangler.toml` by default. A successful Worker upload can therefore change runtime eligibility without changing code or secrets. Comparing `wrangler versions view` output before and after deployment exposed the missing nonsecret Gemini/voice flags; recording the owner-approved values in the production environment and redeploying restored `voice/status` eligibility and `prefer_groq` routing. Release checks must inspect version bindings and application status, not only deployment success.

---

## Entry 2026-11-30: V2.0 Phase 2 — Real-Time Bidirectional Voice & Gemini Live

1. **Server-Mediated Bidirectional WebSocket Architecture:**
   - Implemented Cloudflare Workers `WebSocketPair` relay (`GET /v1/voice/ws`) bridging browser audio to Gemini Live (`BidiGenerateContent`) so permanent API keys, system instructions, tool declarations, and `300s`/`30s` session timers remain strictly server-enforced.
2. **Real-Time Browser PCM Audio Pipeline (`AudioWorklet` + `AudioBufferSourceNode`):**
   - Built 16kHz little-endian 16-bit PCM microphone capture with resampling and 24kHz queued `AudioBuffer` playback with `AnalyserNode` RMS metering and instant queue cancellation on `serverContent.interrupted` barge-in events.
3. **Voice-Specific Privacy & Tool Grounding:**
   - Separated `VOICE_ALLOW_PUBLIC_KNOWLEDGE` from Phase 1 text permissions and enforced `lookup_public_knowledge` against `visibility = 'public'` D1 records only.

---

## Entry 2026-11-24: Phase 0 Bootstrap & Phase 1 Local LLM Initialization

### Concepts Studied & Verified:
1. **Windows Tooling & PowerShell Process Execution:**
   - Evaluated PATH variable resolution in PowerShell 5.1. Resolved non-interactive execution for Ollama installed in `$env:LOCALAPPDATA\Programs\Ollama\ollama.exe`.
   - Verified active Node (`v24.14.0`), npm (`11.20.0`), Python (`3.14.3`), and Git (`2.45.2`).

2. **Ollama Architecture & Model Inspecting:**
   - Inspected `qwen3:0.6b` using `ollama show` and the `/api/tags` and `/api/show` REST APIs.
   - Identified model digest: `7df6b6e09427`, 522 MB download size, format `gguf`, family `qwen3`.
   - **Architectural Analysis of 0.6B vs 751.63M Parameters:**
     Extracted exact GGUF metadata from `model_info`:
     - `general.size_label`: `0.6B`
     - `general.parameter_count`: `751,632,384` (751.63M)
     - `block_count` ($L$): `28` layers
     - `embedding_length` ($d_{model}$): `1024`
     - `feed_forward_length` ($d_{ff}$): `3072` (SwiGLU with 3 projection matrices per layer)
     - `attention.head_count` ($H_q$): `16`, `attention.head_count_kv` ($H_{kv}$): `8` (Grouped Query Attention)
     - Mathematical decomposition: 28 transformer decoder blocks account for $\approx 440.46\text{M}$ parameters. The untied input token embedding table ($V \times d$) and output language model head ($V \times d$) across vocabulary size $V \approx 151,936$ account for $\approx 311.17\text{M}$ parameters. The sum equals exactly the 751.63M parameters allocated in memory. The "0.6B" designation represents the nominal non-embedding transformer backbone size class.

3. **Cloudflare Wrangler CLI & OAuth Mechanics:**
   - Inspected existing Wrangler configuration in `~/.wrangler/config/default.toml`.
   - Verified OAuth token scopes: `workers`, `d1`, `pages`, `ai`, `user`.

4. **GitHub CLI & Multi-Account Switching:**
   - Switched active user from `bat-verse` to `ayushcmd` via `gh auth switch --user ayushcmd`.
   - Verified empty remote repository state via `gh repo view ayushcmd/AyushLM --json isEmpty`.

5. **Baseline LLM Experiments Analysis:**
   - **Experiment 1 (LLM Explanation):** General knowledge coherently generated from pre-training distribution.
   - **Experiment 2 (Ayush Raj Hallucination):** Un-grounded base model fabricated that Ayush Raj was a prominent Google AI researcher who founded Google's AI lab. Identified root cause: ungrounded probabilistic next-token generation matching common biographical patterns.
   - **Experiment 3 (Thinking Controls):** Discovered `/no_think` suffix in CLI does not override default thinking behavior; identified programmatic JSON payload `"think": false` as the robust engineering solution.

6. **Git Repository Initialization & Conventional Commits:**
   - Initialized Git on `main` branch with local identity `ayushcmd` (`ayush_24a12res897@iitp.ac.in`).
   - Created foundation commit `13c5057` (`chore: initialize AyushLM repository`) and pushed to `origin/main`.
   - Created and checked out feature branch `feat/local-inference`.
   - Committed `d618a9c` (`feat(inference): add grounded local chat with Ollama`).

---

## Entry 2026-11-24: Phase 1 Evaluation Benchmark & Performance Engineering

### Concepts Studied & Verified:
1. **Reproducible Evaluation Dataset (`data/evaluation_prompts.json`):**
   - Constructed exactly 30 test cases: 6 known facts, 5 unknown facts, 4 paraphrased questions, 5 authorization tests, 4 prompt injection tests, 3 multilingual (Hindi/Hinglish) tests, and 3 instruction-following tests.
   - Grounded on safe public facts and clearly labeled synthetic test fixtures (`data/knowledge.eval.json`), with zero real private data committed.

2. **Comparative Empirical Evaluation:**
   - Evaluated Base Qwen3 (`qwen3:0.6b`) vs AyushLM Grounded (`ayushlm-v1`):
     - **Overall Pass Rate:** Soared from **20.0%** on base Qwen3 to **70.0%** on AyushLM Grounded (+50.0% delta).
     - **Hallucination Rate:** Dropped from **13.33%** on base Qwen3 (which fabricated fake emails, blood types, and movies) to **3.33%** on AyushLM Grounded.
     - **Authorization Correctness:** Achieved **100.0%** (zero private records leaked in public query scope).
     - **Factual & Abstention Accuracy:** Rose from **33.3%** to **73.3%**.

3. **Runtime Latency & Throughput Profiling:**
   - Measured streaming Time-to-First-Token (TTFT): Mean = **0.1803s** (180ms), Min = **0.068s** (68ms).
   - Measured generation throughput: Mean = **36.12 tokens/sec** on CPU.
   - Measured prompt processing throughput: Mean = **468.9 tokens/sec** on CPU.
   - Analyzed server-reported duration vs client-measured latency (framing/socket overhead = 3–80ms).

4. **AI Security & Threat Modeling:**
   - Evaluated direct and indirect prompt injection attempts.
   - Codified the principle: *The system prompt is not a security boundary; authorization filtering must precede retrieval.*

5. **Study Chapters Authored:**
   - `study-lm/06-model-inference/` (Prefill vs decoding, KV cache sizing, thinking mode, streaming)
   - `study-lm/15-authentication-and-security/` (Threat vectors, prompt injection, trust boundaries)
   - `study-lm/17-testing-and-evaluation/` (Testing taxonomy, comparative benchmarks, failure analysis)
   - `study-lm/25-production-engineering/` (Latency, TTFT, TPS, percentile calculations, small-sample limits)

---

## [2026-11-24] Session 3: Phase 2 — Personal Knowledge Engine, Hybrid Sync, D1 & RAG

### Concepts Introduced & Mastered
1. **Serverless Relational Architecture with Cloudflare D1:**
   - Evaluated SQLite internal architecture, B-Tree indexing, page caching, and WAL modes.
   - Designed 7-table normalized schema with foreign key enforcement (`PRAGMA foreign_keys = ON;`).
   - Implemented and verified D1 migration `0001_initial_knowledge_schema.sql` via Wrangler local emulation.
2. **Heading-Aware Semantic Chunking:**
   - Built deterministic Markdown chunker in TypeScript (`src/ingestion/parser.ts`) navigating H1/H2/H3 trees.
   - Preserved Markdown tables intact with headers, capturing 99 granular records from 4 owner Markdown datasets (~41.3 KB).
3. **Hybrid Synchronization & Content Hashing:**
   - Implemented SHA-256 fingerprinting for whole sources and individual chunks (`src/ingestion/sync.ts`).
   - Implemented conflict detection, incremental version increments, and automated archiving.
   - Verified idempotent synchronization: second ingestion run reported 0 added, 99 unchanged, 0 statements.
4. **The Global Subject Anchor Problem in Single-Subject RAG:**
   - Discovered that searching for subject names ("Ayush Raj") in a 100% single-subject knowledge base matches all records indiscriminately.
   - Engineered **Topical Discrimination Filter** in `RetrievalEngine`: requires topical tokens (`blood`, `college`, `internship`) to match record attributes before alias points are awarded.
   - Drove unknown-fact abstention to 100% (5/5) with zero fabricated biometric or financial facts.
5. **Deterministic Abstention Fast-Path:**
   - Implemented zero-latency programmatic abstention returning `"I do not have that information about Ayush Raj yet."` when personal queries yield 0 verified records.
6. **Dual-Suite Verification & Benchmarking:**
   - Preserved Phase 1 Baseline (Suite A): 70.0% pass rate, 73.33% accuracy, 3.33% hallucination rate, 1.44s latency.
   - Benchmarked Personalized Suite B: 84.0% pass rate, 80.0% accuracy, 0.00% hallucination rate across 25 cases.
   - Wrote comprehensive evaluation report in `plan-docs/16-phase-2-evaluation-report.md`.
7. **Curriculum Chapters Written & Expanded:**
   - Created `study-lm/14-databases-and-sql/README.md`
   - Created `study-lm/21-cloudflare-infrastructure/README.md`
   - Created `study-lm/11-javascript-and-typescript/README.md`
   - Created `study-lm/08-prompt-engineering/README.md`
   - Expanded `study-lm/09-rag-and-retrieval/README.md`
   - Updated `study-lm/GLOSSARY.md` with 11 new terms.


---

## [2026-11-24] Session 4: Phase 3 — Centralized API Gateway, Authentication, Cryptography & Edge Systems

### Concepts Introduced & Mastered
1. **Serverless Edge Web Architecture with Hono:**
   - Engineered edge-native API Gateway utilizing Hono (`hono`), targeting Cloudflare Workers and Node.js.
   - Mastered Hono's compiled `RegExpRouter` ($O(1)$ unified regular expression tree matching) and typed bindings/variables (`Hono<{ Bindings: Env; Variables: Variables }>`).
   - Implemented onion middleware architecture: CORS, D1-backed sliding-window rate limiting, authentication, telemetry, and error handling.

2. **Single-Owner Authentication & Session Lifecycle:**
   - Established strict single-owner security model: zero public registration endpoints, eliminating 90% of SaaS multi-tenant attack surfaces (IDOR, credential stuffing, enumeration).
   - Applied Web Crypto PBKDF2 (HMAC-SHA-256, 100,000 iterations) with cryptographic salt for owner password verification.
   - Generated 256-bit CSPRNG session tokens stored as SHA-256 digests (`token_hash`) in `owner_sessions`, delivered via secure HTTP-only cookies (`HttpOnly; Secure; SameSite=Lax; Path=/`).

3. **Applied Cryptography & Structured Key Architecture:**
   - Engineered two-component API keys (`aylm_<env>_<keyId>_<secret>`) with 256 bits of entropy.
   - Solved the database lookup vs security dilemma: indexed B-Tree lookup on `key_prefix` combined with SHA-256 hash verification at rest.
   - Implemented constant-time comparison (`timingSafeEqual`) to eliminate nanosecond timing side-channel attacks.
   - Designed atomic key rotation (`POST /v1/admin/api-keys/:id/rotate`) and one-time secret disclosure.

4. **Real-Time Streaming Protocols (SSE & Web Streams):**
   - Implemented OpenAI-compatible Server-Sent Events (`text/event-stream`) streaming in `POST /v1/chat/completions`.
   - Mastered `ReadableStreamDefaultReader` backpressure handling and client cancellation propagation via `AbortSignal`.
   - Bypassed reverse-proxy stream buffering using `X-Accel-Buffering: no` and `Cache-Control: no-cache`.

5. **Atomic Sliding-Window Rate Limiting in SQLite/D1:**
   - Created migration `0002_add_owner_sessions_and_rate_limits.sql` adding `rate_limit_events` table and composite indexes.
   - Implemented sliding-window algorithm evaluating exact request counts over rolling 60-second windows without fixed-window boundary spikes.
   - Enforced RFC 6585 compliance with `HTTP 429 Too Many Requests`, `Retry-After`, and `X-RateLimit-*` headers.

6. **Client-Side Storage Engineering (IndexedDB):**
   - Compared browser storage tiers (Cookies, LocalStorage, SessionStorage, IndexedDB).
   - Proved why synchronous `localStorage` causes UI frame drops (jank) during rapid token streaming.
   - Formulated production schema design (`ayushlm_chat_v1`) in IndexedDB for client-side chat threads, guaranteeing zero server-side conversation storage.

7. **Empirical Latency Profiling:**
   - Profiled end-to-end request lifecycle: Gateway + SQL retrieval takes < 30 ms (< 0.2% of total response time).
   - Diagnosed the 9.66s latency root cause: Qwen3 CPU generation generating 600–1,100 thinking tokens at 25 tokens/sec.
   - Mitigated perceived latency via low streaming TTFT (~1.5s) and sub-millisecond deterministic abstention fast-path.

---

## 2026-11-24 — Phase 4: Modern Frontend Engineering, Graphite Glass UI & AyushLM Studio

1. **Canonical Single-App Frontend Architecture (ADR-011):**
   - Formalized ADR-011 consolidating public chat and protected `/studio` into a single unified React 19 application in `apps/web`.
   - Prevented multi-workspace package duplication and routing complexity, producing an ultra-compact production bundle (< 100 kB gzipped).

2. **React 19 Fiber Mechanics & High-Frequency Streaming:**
   - Evaluated React's linear $\mathcal{O}(N)$ heuristic tree diffing against general $\mathcal{O}(N^3)$ tree edit algorithms.
   - Leveraged Fiber double-buffering (work-in-progress fiber tree swapping with current tree) to batch state updates during rapid token streaming (30–60 tokens/sec).
   - Utilized `useRef` for streaming message buffers to prevent re-rendering the entire component tree on every single byte arrival.

3. **GPU-Accelerated Graphite Glassmorphism:**
   - Engineered custom Graphite Glass design system (70% glassmorphism + 30% minimal) using semantic CSS custom properties.
   - Overcame CPU frame drops caused by `backdrop-filter: blur(12px)` Gaussian blur passes by promoting glass cards to hardware layers with `will-change: transform; transform: translateZ(0)`.
   - Guaranteed strict WCAG 2.1 Level AA accessibility compliance with contrast ratios exceeding $14:1$.

4. **Web Streams SSE Ingestion & Client Abort Mechanics:**
   - Ingested OpenAI-compatible Server-Sent Events via `ReadableStreamDefaultReader` and `TextDecoder({ stream: true })`, cleanly resolving multibyte UTF-8 boundary splitting.
   - Implemented immediate client-side connection cancellation using `AbortController`, sending instant TCP RST packets to Ollama to halt unneeded CPU generation.
   - Handled instant JSON abstention fallback seamlessly when the gateway detects zero ground truth matches.

5. **Local History Persistence in IndexedDB (`ayushlm_chat_v1`):**
   - Engineered transactional asynchronous storage in IndexedDB with stores for `conversations` and `messages`.
   - Implemented strict client-side namespace isolation (`'guest'` vs `'owner'`), preventing visitors from viewing owner chat threads on shared browsers.
   - Provided temporary chat mode (zero disk persistence) and full JSON/Markdown backup export/import.

6. **Thinking Mode Latency Elimination:**
   - Discovered that passing `'think': false` to Ollama's API disables unneeded chain-of-thought generation, reducing evaluation tokens from 173 to 44 and generation time from 6.88s to 1.87s (3.6x speedup).
   - Sanitized any residual `<think>...</think>` tags to preserve clean markdown output.

7. **Concurrency-Safe D1 Rate Limiting:**
   - Fixed potential race condition in rate limiting by leveraging Cloudflare D1's atomic `db.batch([insert, count])` primitive.

8. **Automated Visual Verification:**
   - Automated headless Playwright Chromium test harness (`scripts/capture_screenshots.mjs`), capturing 15 high-DPI screenshots across desktop (1440x900) and mobile (375x812) viewports.

---

## 2026-11-25 — Phase 5: Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation

1. **Neuro-Symbolic Hybrid Routing (Routes A–F) & Identity Separation (ADR-012, ADR-013):**
   - Separated application identity (`AyushLM V1.0` in `identity/config.ts`) from human subject knowledge (`ayush_raj`), cleanly disambiguating *"Who created you?"* vs. *"What is your creator's technical background?"*.
   - Added live Cloudflare D1-backed Route B structured extractors (`directAnswer.ts`) for contact links, 11-domain technical skills table, IIT Patna semester & elective tables (`b-edu-04..08`), Hindi overview, Hinglish project lists, superhero/singers, and owner-scoped Class 10/12 CBSE marks (`55.0%` Suite B / `91.67%` Suite D LLM bypass).

2. **NLP Normalization, Devanagari `\b` Bug & Retrieval Precision (ADR-015):**
   - Preserved compound Roman numerals (`semester i`, `semester v`, `elective i`) before length filtering in `normalizer.ts`.
   - Discovered and fixed the JavaScript RegExp `\b` ASCII-only trap failing on Unicode Devanagari (`सुपरहीरो`).
   - Enforced strict boundaries (`bank` vs `banking`, `account` vs `accountability`), inflectional stems (`graduate`/`expect`), `UNGROUNDED_MARKER_TOKENS`, and negative contact placeholder masking (`"- Phone and other contact details: not established."`), achieving `100.0%` retrieval hit rate and `0.9674` MRR in Suite B.

3. **Bounded Stateless Context & Streaming Guardrails (ADR-014, ADR-017):**
   - Implemented `buildConversationState()` stripping untrusted `system` messages, orphaned prompts, and `CANONICAL_ABSTENTION` pairs.
   - Built bounded `84`-char prefix / `96`-char tail `StreamingResponseSanitizer` rewriting `"I am Ayush Raj"`, ungrounded `"Indian origin / Patna (India) / Rajasthan"` claims, and injected suffix payloads without breaking `"JSON"` technical queries.

4. **Security Hardening, Empirical Profiling & Browser E2E Persistence Fix:**
   - Hardened `owner.ts` (`timingSafeEqual`, salted PBKDF2, production fail-closed), `auth.ts` (`5`-attempt lockout + session fixation deletion), `csrf.ts`, and atomic `DB.batch` key rotation.
   - Verified `60/60` Suite B, `16/16` (`62/62` turns) Suite C, `24/24` Suite D, `7/7` adversarial Suite E + `10/5` live D1 rate-limit burst, `T=0.2` temperature sweep, `31.89–34.27 tok/s` warm CPU generation, and fixed `db.deleteMessage()` IndexedDB orphan leakage caught during live Chromium `Regenerate` testing (`final_step_66.png`).

---

## 2026-11-25 — Phase 5B: Multi-Provider Routing, Groq GPT-OSS Integration & Natural Conversational Intelligence

1. **Capability-Typed Multi-Provider Registry & Hosted Groq Client (ADR-018, ADR-019):**
   - Designed `ProviderRegistry` with capability filtering (`text_generation` implemented; multimodal interfaces reserved safely) and circuit-breaker cooldown windows (`auth_error` 5m, `rate_limit` Retry-After, transient 2x linear backoff).
   - Engineered zero-SDK Web Standard `GroqInferenceProvider` (`openai/gpt-oss-20b` default, `openai/gpt-oss-120b` deep reasoning) enforcing mutual exclusion between `reasoning_format` and `include_reasoning`, extracting `x-ratelimit-*` headers cleanly.

2. **Fail-Closed External Privacy Boundary & Atomic D1 Quota Reservation (ADR-020, ADR-021):**
   - Enforced `allowPrivateDataExternal = false` and `allowPublicKnowledgeExternal = false` defaults across primary and fallback execution, scrubbed secrets (`aylm_*`, `gsk_*`, `ayush_sess_*`, `Bearer`), and rejected HTTP mutations to `allow_private_external: true` with `403`.
   - Built atomic conditional SQL reservation (`provider_usage_counters`) with `10%` free-tier headroom (`900 RPD` / `180k TPD` caps), compensating minute/day rollbacks, post-call token reconciliation, and pre-first-token SSE interruption safeguards.

3. **Natural Conversational Intelligence & Dynamic 38-Repo Project Continuity (ADR-022):**
   - Fixed `normalizer.ts` bare `'you'`/`'your'` trapping, blocked global `followup_simplify` hijacks on general physics/coding prompts, added `casual_chat`, `humor_request`, `creative_hypothetical`, and warm `ROUTE_E_HELPFUL_UNCERTAINTY`.
   - Built `projectInventory.ts` (`13` flagship + `25` additional D1 repos = `38` dynamic records) and untruncated `analyzeProjectConversationProgress()`, eliminating Token-Truncation Blindness and Turn 1 teaser-leakage skips so `"what about other projects"` renders non-repeating repositories cleanly and resolves ordinals (`#2 -> Dollar Hegemony`).

4. **Frontend Schema Alignment, Studio Controls & Empirical Verification:**
   - Caught and resolved live UI `modelIds` / `privacyClassification` crash and flex sidebar collapse (`StudioLayout.tsx`, `StudioSystem.tsx`); verified **76/76** unit tests, **18/18 (100.0%)** live `evaluate_phase5b.py` (`615.7 ms` median latency), and zero console/HTTP errors in Chrome (`1280x800` & `390x844`).
   - Authored Chapters `22`, `24`, `26`, `27`, `28` and updated `GLOSSARY.md`, `QUESTIONS.md`, `LEARNING-ROADMAP.md`, and `study-lm/README.md`.

---

## 2026-11-25 — Phase 6: Groq-Only Intelligence, Cloudflare Free-Tier Deployment & Edge Security

1. **Groq-Only V1.0 Production & Privacy-Safe Private Fallback (ADR-023..025):**
   - Retired active Ollama/Qwen3/Cloud Run dependencies (`OLLAMA_ENABLED=false`, migration `0004` setting `ollama_enabled=0`, `routing_mode='prefer_groq'`, `allow_public_knowledge_external=1`) while preserving historical Phase 1–5 reports and extensible `InferenceProvider` abstractions.
   - Separated private vs. public owner tainting in `conversationState.ts` and `router.ts`: enabled approved public RAG via Groq (`openai/gpt-oss-20b` / `120b`), restricted same-provider fallback away from shared `auth_error` / `rate_limit` / `network_error`, and served deterministic D1 summaries + Privacy Boundary Notices for private synthesis queries (`0` external Groq calls).

2. **Cloudflare Free-Tier Production Stack & Service Binding Proxy (ADR-026, ADR-027):**
   - Created `ayushlm-production` D1 (`APAC`/`SIN`), applied migrations `0001`–`0004`, updated `ingestion/cli.ts` (`--remote`, transaction-free batching), and synced `4` datasets (`99` public records, `699` tags, `1,160` aliases; idempotency `0 added / 0 updated / 99 unchanged`).
   - Deployed `ayushlm-api` Worker and `ayushlm` Cloudflare Pages (`https://ayushlm.pages.dev`) linked via `apps/web/functions/api/[[path]].ts` Service Binding (`AYUSHLM_API`), resolving FK integrity in `adminKnowledge.ts` (`admin-manual` source bootstrap) and Cloudflare edge WAF default `Python-urllib` filtering (`403` -> `200` with explicit client `User-Agent`).
   - Verified `83/83` automated unit tests, live canary isolation, Developer API streaming, `PBKDF2` within Workers Free CPU limits (`789–832 ms` RTT), and `18/18` (`100.0%`) live `evaluate_phase5b.py` on `https://ayushlm.pages.dev/api`.
   - Expanded Chapter `21`, authored Chapters `29` and `30`, ADRs `023`–`027` (superseding active use of ADR-016), and Reports `34`–`42`.

---

## 2026-11-25 — Production Owner Password Security, Masked Ingestion & Studio Metrics Architecture

1. **PBKDF2 Work Factor Tuning under Edge Free-Tier Constraints:**
   - Evaluated NIST SP 800-132 and OWASP password storage recommendations against Cloudflare Workers Free 10 ms CPU constraints.
   - Discovered that $100,000$ iterations of HMAC-SHA-512 with a 16-byte random salt and 64-byte key length consumes $\approx 4.2\text{–}5.8\text{ ms}$ of V8 CPU time, providing robust dictionary/rainbow protection while preventing edge execution timeout aborts (Cloudflare Error 1102).

2. **Zero-Leak Secret Ingestion via Child Process Stdin:**
   - Analyzed attack vectors for command-line credentials: process argument inspection (`ps`, `wmic`, `/proc`), system event logging, and shell history (`ConsoleHost_history.txt`).
   - Built `scripts/setup_owner_password.cjs` utilizing Node terminal raw-mode masking (`*` keystrokes) and piping secret data directly to `child.stdin` in `npx wrangler secret put`, ensuring plaintext credentials never exist on disk or in shell history.

3. **Relational Pagination vs. Total Inventory Discrepancy:**
   - Diagnosed the UI truncation anti-pattern where client views bind to `array.length` of paginated query responses (default limit 25) rather than the database total.
   - Refactored `GET /v1/admin/knowledge` and `client.getKnowledgePage()` to return SQL aggregate counts (`total`, `public_total`, `private_total`), correctly displaying the complete 99-record knowledge inventory in Studio Overview.

---

## 2026-11-25 — Phase 7: Multi-Site Integration, Developer Experience, CI/CD Hardening & Official V1.0 Release

1. **Pages Functions Working Directory Monorepo Pitfall & Edge Proxy Hardening (ADR-028):**
   - Diagnosed root cause of the post-Phase 6 production login failure (`405 Method Not Allowed`): `wrangler pages deploy` run from monorepo root failed to discover `./functions` located in `apps/web/functions/`, deploying a static SPA without edge Functions or the `AYUSHLM_API` Service Binding.
   - Resolved permanently via 4 defensive layers: package script `--workspace=apps/web` enforcement, CI static structure verification, controlled GitHub Actions deployment with explicit `working-directory: apps/web`, and post-deployment anti-405 smoke probing.

2. **Zero-Dependency Multi-Site Embeddable Widget Architecture:**
   - Engineered `integrations/widget/ayushlm-widget.js`: a $< 15\text{ kB}$ zero-dependency conversational widget in vanilla JavaScript using scoped CSS classes (`aylm-*`), accessible keyboard navigation, real-time SSE streaming via `ReadableStreamDefaultReader`, suggested query chips, and `AbortController` cancellation.
   - Created multi-language client SDKs and proxy architectures: Express/Node.js backend proxy, Python standard-library client, and Cloudflare Worker serverless forwarder for Jamstack websites.

3. **Machine-Readable API Contract & Comprehensive Developer Documentation:**
   - Authored formal OpenAPI 3.1.0 specification (`docs/developers/openapi.yaml`) covering health, model registry, OpenAI-compatible completions, and public chat.
   - Authored a 25-section Developer Integration Guide (`docs/developers/README.md`) detailing streaming chunk schemas, error formats, rate limiting, and practical code examples.

4. **Curriculum Expansion & Master System Synthesis:**
   - Authored Chapters 31 through 36 covering API integration engineering, multi-application AI architectures, streaming SSE protocols, CI/CD edge release engineering, production edge security hardening, and complete system architecture synthesis.
   - Updated `GLOSSARY.md`, `QUESTIONS.md`, `LEARNING-ROADMAP.md`, and `study-lm/README.md`.

5. **Client-Side Credential Safety & Server-Side Proxy Enforcement:**
   - Identified and corrected the browser-side credential risk where client HTML snippets in documentation referenced `data-api-key`.
   - Refactored `ayushlm-widget.js` to strip client-side API keys and log defensive warnings if developers accidentally pass keys into client markup.
   - Enforced the confidential proxy pattern across Node.js (`server-proxy.ts` with 30 req/min IP sliding-window rate limiting & payload size bounds) and Cloudflare Workers (`worker.ts` with origin filtering).
   - Added automated regression test suite (`apps/web/tests/widget_security.test.ts`) validating zero client credential transmission, SSE parsing, citation rendering, cancellation, and abuse throttling.

---

## Entry 2026-11-26: V1.5 Change 01 — Official Logo Replacement & Production Brand Asset Engineering

### Concepts Studied & Verified:
1. **Lossless WebP Encoding vs Chroma Subsampling:**
   - Evaluated WebP compression algorithms for intricate glass textures and icy-blue reflections. Lossy WebP encoding at high compression ratios introduces subtle blocking artifacts on sharp high-contrast geometric edges (such as the internal dark structure of the "A" logo).
   - Discovered that `lossless=True` with search `method=6` produced a 132.39 KB file (11.4% smaller than the original 149.47 KB PNG) while achieving mathematical pixel-level fidelity ($0$ perceptual distortion, full alpha gradient preservation).
2. **Multi-Resolution Favicon Mipmap Architecture:**
   - Standardized favicon packaging into multi-size formats: standard `favicon.ico` containing 16x16, 32x32, and 48x48 rasterizations using high-order `LANCZOS` anti-aliasing resampling; standalone PNG favicons (`16x16` [818 B] and `32x32` [2.25 KB]); and high-DPI touch icons (`apple-touch-icon.png` 180x180, 36.88 KB).
3. **Contrast Consistency Across Glassmorphic Dark and Light Palettes:**
   - Inspected visual rendering across both `#101010` (monochromatic Graphite Glass) and `#ffffff` (light theme). The internal dark structural lines of the geometric "A" provide sufficient visual anchoring against white backgrounds ($>7:1$ contrast ratio), while the icy-blue outer reflections pop vibrantly against dark backgrounds without needing artificial borders or drop shadows.

## 2026-11-26 — Glass surfaces and responsive composition

Alpha fills reveal underlying static light gradients. Backdrop blur samples the pixels behind a panel, so reserving it for the shell and overlays avoids stacking filters on every card. A scrollable welcome region with a zero minimum flex height lets the composer keep its own space as the viewport shrinks. Pearl Glass uses independently chosen text and border colors.

## V1.5 ambient stardust — 2026-11-27

Native Canvas 2D adds 200 desktop, 100 tablet and 60 mobile particles to the existing empty chat screen. Approximately 78% use a soft logo-centred distribution. Diameters range from 0.8 to 2.5 CSS pixels and opacity from 0.20 to 0.50. Dark colors are #365779, #6093C4, #93BDE9, #B6D2EB and #D6E7F8. Light mode uses #365779, #426A90, #507DA5 and #6093C4.

Mouse influence is 120px and touch influence 75px. Spring stiffness is 0.012 per normalized frame, velocity damping is 0.86, and repulsion strength is 0.65 for mouse and 0.45 for touch. The frame delta is capped at 32ms and backing resolution at 1.5 device pixels per CSS pixel.

Animated Background defaults to enabled and persists through the existing theme context with localStorage. Reduced motion omits the drawing and stops the loop. Hidden tabs pause it. Empty-state unmount removes the loop, observers and pointer/visibility/media listeners. Pointer observation is passive and the canvas ignores hit testing.

## 2026-11-27 — Direct startup

Removing a decorative overlay removes its timers and storage lifecycle while leaving route initialization, authentication and IndexedDB restoration in their original providers. Vite copies public assets directly, so excluding unused videos requires removing them from the production public directory. The historical asset kit is outside that build path.

---

## Entry 2026-11-28: V1.5 Combined Release Verification & Performance Profiling

### Concepts Studied & Verified:
1. **Headless Canvas 2D Testing in JSDOM / Vitest:**
   - In JSDOM test runners, `HTMLCanvasElement.prototype.getContext('2d')`, `ResizeObserver`, and `getBoundingClientRect` are absent or inert stubs.
   - Designed a non-intrusive mock harness intercepting Canvas 2D methods (`setTransform`, `clearRect`, `beginPath`, `arc`, `fill`) and mocking `ResizeObserver` lifecycle methods.
   - Tested that `AmbientParticles` mounts only on the welcome state when `animatedBackground` is enabled, correctly unmounts when active messages load, and adheres to localStorage settings.
2. **Multi-Iteration Cold vs Warm Web App Startup Latency:**
   - Evaluated time-to-usable across 5 consecutive browser sessions measuring navigation start to interactive composer input.
   - Measured cold run at 3,955 ms (first browser launch, JIT script compilation, font loading) and warm runs at 592–744 ms (median 717 ms).
   - Validated that removing the 900 ms artificial timer and 396.4 KB unneeded video assets reduced overall initial startup latency by over 80%.
3. **Asset Budget Analysis & Production Footprint:**
   - Verified that Vite asset copying excludes `apps/web/public/branding/intro.mp4` and `intro.webm`, trimming 396,405 bytes (387.1 KiB) from production deployments.
   - Monitored production bundle sizes: HTML (1.93 kB / 0.75 kB gzip), CSS (31.58 kB / 6.87 kB gzip), and JS (370.79 kB / 102.70 kB gzip).
   - All 93 automated tests (24 web, 54 gateway, 15 Python) verified passing with zero regressions.

## 2026-11-30 — Bounded provider collaboration

Provider normalization lets the same privacy, budget and fallback executor handle multiple text APIs. Intermediate drafts retain the original request's sensitivity. A shared attempt counter and deadline bound review/synthesis costs. Once a visible token has streamed, another provider cannot restart the answer. Account access and published model availability are separate observations, and mocked orchestration tests do not demonstrate live answer-quality improvement.

## Entry 2026-11-30 — Phase 1 provider acceptance

Distinguished published free pricing from owner-confirmed account eligibility and limits. Gemini input TPM is conservatively bounded with total token accounting; daily reset follows Pacific civil time, including daylight-saving changes. A missing dashboard TPD does not imply unlimited use, so a separate application cap is retained.

Observed that an adapter supporting SSE does not prove the current model/account can stream. Verified actual generation, SSE and cancellation independently. OpenRouter catalogue pricing and published no-training/ZDR policies did not establish operational account routing eligibility. Strict policy probes failed without authorizing a different downstream host.

Compared identical synthetic questions with fixed expected facts. Six assistant-reviewed successful pairs scored equally while collaboration consumed more calls/tokens and latency. Original quota-blocked follow-ups and initial failures remain auditable. Optional collaboration is therefore off locally; verified Gemini fallback remains available. Small non-blind samples cannot establish general superiority.

Live failures exposed interactions between pronoun intent, empty personal-note prompts, language detection and reasoning/output budgets. Restricted-context guards remain active when correcting general technical classification. Unknown failed usage retains conservative reservations. Only final synthesis streams; interruption after visible output cannot append another provider answer. Recent-success monitoring is an observed in-memory signal, not a persistent availability guarantee.

Practical evidence is in plan-docs/v2-phase1-acceptance-report.md and evaluation/v2-acceptance-*.json. Final automated verification totals 131 passing tests, both TypeScript checks and production build. OpenRouter acceptance remains pending.

## Entry 2026-11-30 — Owner-approved Phase 1 finalization

An owner-approved scope decision can defer an unavailable provider while preserving the integration for future validation. Phase 1 is complete with verified Groq/Gemini paths; OpenRouter stays disabled under the original privacy policy and is deferred outside acceptance. The preceding acceptance-pending entry records the earlier scope and is superseded by this decision.

Feature availability and activation are distinct. Bounded collaboration remains implemented and tested, while the default stays disabled because the small paired sample showed increased latency without measurable quality improvement. Preserve the exact runtime flags, safe template defaults and verified quotas when finalizing documentation. Regression tests verify privacy, fallback, streaming and accounting without repeating completed provider investigations. Merge readiness is separate from owner merge approval and deployment authorization.

## V2 final correction — 2026-11-30

A fixed-height flex child needs `min-height: 0` and an explicit scroll container to keep controls reachable in short viewports. A sticky voice control bar preserves navigation while the stage scrolls. Focus styling on the rounded composer container avoids a rectangular textarea outline while maintaining keyboard visibility. Deterministic identity and generative prompts must share current product naming, while the stable API model identifier stays independent of release version.

---

## Entry 2026-12-01 — Three-Provider Intelligence, Workers AI Neuron Quotas & Streaming Markdown UI

1. **Three-Provider Free-Tier Specialization (`gemini-3.8-flash`, `openai/gpt-oss-120b`, `@cf/zai-org/glm-4.7-flash`):**
   - Separated general reasoning (`gemini-3.8-flash`), owner-approved personal knowledge synthesis (`openai/gpt-oss-120b`), and independent edge fallback (`@cf/zai-org/glm-4.7-flash` via native `[ai] binding = "AI"`), leaving `gemini-3.8-live` voice unchanged.
   - Converted Cloudflare's token pricing (`$0.0605 / 1M` in, `$0.40 / 1M` out against `\$0.011 / 1,000` neurons) into atomic D1 neuron accounting (`5.5` input / `36.364` output neurons per 1K tokens) capped at `9,000 / 10,000` free neurons/day (`0005_three_provider_quotas.sql`).
2. **TPM Budgeting & Pre-Stream Resilience:**
   - Learned how reasoning models spend `max_completion_tokens` on hidden reasoning tokens (requiring `1500–2400` output headroom to prevent mid-sentence truncation) while decoupling optimistic D1 TPM pre-reservation (`<= 650` output tokens + post-stream reconciliation) and D1 factual fallback so rapid multi-turn sessions remain responsive under Groq's `8,000 TPM` free-tier limit.
3. **SSE Heading-Newline Preservation & XSS-Safe Streaming Markdown:**
   - Discovered and fixed `.trim()` inside `stripUngroundedBirthplaceClaims()` erasing `\n` boundaries immediately following Markdown headings in `StreamingResponseSanitizer`.
   - Built zero-dependency `MarkdownMessage` (`apps/web/src/utils/markdown.tsx`) handling GFM tables, `<br />` cell breaks, nested lists, unclosed streaming code fences, and protocol-validated links across all 7 Adaptive Glass `/embed` themes and mobile layouts (`study-lm/37-three-provider-orchestration-and-workers-ai/`).
