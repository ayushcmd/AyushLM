# Learning Roadmap — Mastering AI Engineering through AyushLM

This roadmap outlines the progressive conceptual milestones corresponding to each implementation phase of **AyushLM V1.0**.

---

## Phase 0: Foundations, Tooling & Mechanics (Completed)
- [x] **Git Internals:** Content-addressable object database (blobs, trees, commits, tags), HEAD pointer, staging index, working tree.
- [x] **Command Line & Runtime Environments:** Windows PowerShell process models, PATH discovery, exit codes, and environment variables.
- [x] **LLM Inference Runtimes:** How Ollama wraps `llama.cpp` / `ggml`, manages local model registries, and serves HTTP endpoints.
- [x] **Probabilistic Text Generation:** Token prediction, auto-regressive generation, and why LLMs hallucinate plausible-sounding falsehoods.
- [x] **Baseline Evaluation:** Establishing baseline prompts to evaluate ungrounded models.

---

## Phase 1: Local Model Configuration, Evaluation & Performance (Completed)
- [x] **Transformer Architecture Deep-Dive:** GQA attention heads ($H_q=16, H_{kv}=8$), SwiGLU FFN ($d_{ff}=3072$), untied embedding tables ($311\text{M}$ params), total parameter count derivation ($751.63\text{M}$).
- [x] **Inference Lifecycle:** Prefill parallel processing vs autoregressive decoding loop, KV cache memory footprint ($235.9\text{ MB}$ for 2048 tokens).
- [x] **Logits, Softmax & Temperature:** Mathematical derivation of temperature scaling on probability distributions:
  $$P(w_i) = \frac{\exp(z_i / T)}{\sum_j \exp(z_j / T)}$$
- [x] **Thinking Mode Control:** Bypassing chain-of-thought overhead using `"think": false` in API payloads.
- [x] **Evaluation Methodology:** 30-case evaluation suite measuring factual accuracy, hallucination rate, abstention accuracy, and authorization correctness independently.
- [x] **Comparative Evaluation:** Empirical comparison showing RAG increases pass rate from 20.0% to 70.0% and slashes hallucination rate from 13.3% to 3.3%.
- [x] **Performance Benchmarking:** Streaming TTFT (180ms), generation speed (36.1 TPS), client vs server latency, percentile estimation stability.
- [x] **AI Security Foundations:** Defense-in-depth, prompt injection, and why system prompts are not security boundaries.

---

## Phase 2: Knowledge Engineering, RAG Mechanics & Database Foundation (Completed)
- [x] **Parametric vs Non-Parametric Knowledge:** Decoupling knowledge updates from model retraining via external relational storage.
- [x] **Heading-Aware Semantic Chunking:** AST-based document partitioning preserving tables and hierarchical ancestor breadcrumbs.
- [x] **The Global Subject Anchor Problem:** Topical discrimination algorithms separating persona tokens (`ayush`, `raj`) from subject tokens.
- [x] **Multilingual Alias Indexing:** Cross-script Devanagari transliteration, NFKC Unicode normalization, and phonetic synonym matching.
- [x] **Relational Schema Design & D1 Migrations:** SQLite relational tables (`knowledge_records`, `knowledge_tags`, `knowledge_aliases`), composite B-Tree indexes, and incremental content-hash synchronization.
- [x] **Defensive Context Isolation:** SQL-level access control enforcement (`WHERE access_level = 'public'`) preventing prompt injection leaks.

---

## Phase 3: Edge Computing, Modern API Gateway, Cryptography & Streaming (Completed)
- [x] **Serverless Edge Runtimes:** V8 isolates vs containers, sub-5ms cold starts, and global request routing.
- [x] **Hono Framework Architecture:** Onion middleware pipelines, typed contexts (`c.env`, `c.req`), and $O(1)$ compiled `RegExpRouter` trees.
- [x] **Real-Time Streaming Protocols:** Server-Sent Events (SSE) `text/event-stream` wire framing, Web Streams API backpressure, and client `AbortSignal` cancellation.
- [x] **Applied Cryptography:** CSPRNG entropy ($H(X) = 256\text{ bits}$), fast digests (SHA-256) for machine keys vs slow KDFs (PBKDF2 with 100,000 iterations) for passwords.
- [x] **Side-Channel Defense:** Constant-time verification (`timingSafeEqual`) eliminating nanosecond timing leakage vulnerabilities.
- [x] **Structured API Key Lifecycle:** Two-component keys (`aylm_<env>_<keyId>_<secret>`), $O(1)$ prefix index lookups, one-time disclosure, revocation, and atomic rotation.
- [x] **Distributed Rate Limiting:** Atomic sliding-window event logging in SQLite/D1, RFC 6585 HTTP 429 semantics, and client exponential backoff with full jitter.
- [x] **Client-Side Storage Architecture:** Browser storage comparison (Cookies, LocalStorage, IndexedDB), avoiding synchronous UI frame drops, and transactional chat persistence.
- [x] **OpenAI API Specification Compatibility:** `/v1/models`, `/v1/chat/completions` (JSON and SSE formats), and decoupled `InferenceProvider` abstractions.

---

## Phase 4: Modern Frontend Engineering, Graphite Glass UI & Studio (Completed)
- [x] **Canonical SPA Architecture (ADR-011):** Single Vite + React 19 web application in `apps/web` consolidating public chat and protected `/studio` management without package fragmentation.
- [x] **React 19 & Component Architecture:** Fiber reconciliation ($\mathcal{O}(N)$), hook-based state management, Tailwind CSS custom semantic design tokens, and Lucide React icons.
- [x] **Graphite Glass Design System:** 70% Graphite Glass + 30% Minimal aesthetic, GPU layer promotion via `will-change: transform`, and WCAG 2.1 AA accessible contrast ratios ($>14:1$).
- [x] **Real-Time Web Streams SSE Ingestion:** `ReadableStreamDefaultReader` chunk ingestion, `TextDecoder` multi-byte boundary handling, instant JSON abstention fallback, and user cancellation via `AbortController`.
- [x] **Local History & IndexedDB Persistence:** Asynchronous transactional storage in `ayushlm_chat_v1`, guest vs owner namespace isolation, temporary chat mode, cascading deletion, and JSON/Markdown export/import.
- [x] **AyushLM Studio Administration:** Single-owner authentication, knowledge record CRUD with default-private guardrails, dataset content-hash synchronizer, API key generator with 1-time secret disclosure, playground tester, and telemetry analytics.
- [x] **Visual Verification & Automated Screenshots:** Playwright Chromium automation capturing 15 high-DPI screenshots across desktop and mobile viewports into `plan-docs/screenshots/`.

---

## Phase 5: Hybrid Intelligence, Guardrails & Production Evaluation (Completed)
- [x] **Conversational State & Identity Separation (ADR-013, ADR-014):** Separated `AyushLM V1.0` assistant identity from `Ayush Raj`, built bounded stateless conversation repair (`buildConversationState`), and handled follow-ups (`more`, `those skills`, `summarize`).
- [x] **Hybrid Intelligence Engine (ADR-012, ADR-015):** Built Routes A–F (`intent.ts`, `directAnswer.ts`, `router.ts`), preserved Roman numeral semesters (`semester i..viii`, `elective i`), fixed Devanagari JS `\b`, and eliminated negative contact-stub / unknown leaks (`60/60` Suite B, `24/24` Suite D).
- [x] **Safety Guardrails & Security Hardening (ADR-017):** Implemented bounded prefix/tail `StreamingResponseSanitizer`, `timingSafeEqual` SHA-256 auth, salted PBKDF2, login `429` throttling, CSRF origin checks, atomic `DB.batch` key rotation, and `7/7` injection immunity.
- [x] **Multi-Suite Empirical Profiling & Live E2E (ADR-016):** Preserved Suite A (`21/30`), verified Suite C (`16/16` scenarios / `62/62` turns), live D1 burst (`200=10 / 429=5`), `T=0.2` temperature sweet spot, `1.34–1.62s` warm TTFT, and live Chromium + IndexedDB persistence fix.
- [x] **Phase 5B Multi-Model Routing, Hosted Groq Adapter & Entity State (ADR-018..022):** Capability-typed `ProviderRegistry`, Web-Fetch `GroqInferenceProvider` (`gpt-oss-20b/120b`), fail-closed external privacy gate, atomic D1 `provider_usage_counters`, pre-first-token single-hop failover, untruncated 38-repo D1 project tracking, casual/humor/creative dialogue routing, and Owner Studio controls (`76/76` unit, `18/18` Phase 5B live evals).

---

## Phase 6: Groq-Only Cloud Production & Free-Tier Cloudflare Infrastructure (Completed)
- [x] **Same-Origin Edge Networking & Service Bindings (ADR-026):** Deployed Cloudflare Pages `ayushlm` + Pages Function `/api/[[path]].ts` proxy + Service Binding `AYUSHLM_API` -> Worker `ayushlm-api`, enabling `HttpOnly; Secure; SameSite=Lax` cookies, CSRF `X-Forwarded-Host` validation, and unbuffered SSE streaming.
- [x] **100% Free-Tier Cloud Deployment & Remote D1 (ADR-027):** Provisioned `ayushlm-production` D1 (APAC), applied migrations `0001–0004`, verified remote idempotent sync (`4` sources, `99` public records), verified `PBKDF2` within Workers Free `10ms` CPU bounds, and secured secrets via Wrangler Secrets (`$0.00/mo`).
- [x] **Groq-Only V1.0 Architecture & Trade-Offs (ADR-023..025):** Discontinued active Qwen3/Cloud Run container dependency cleanly while preserving historical artifacts, opened Groq external RAG strictly for approved public excerpts, and served deterministic D1 summaries + Privacy Boundary Notices for private synthesis queries.

---

## Phase 7: Final Production Acceptance, Multi-Site Integration, CI/CD & Official Release (In Progress)
- [x] **Production Acceptance & Owner Verification (Task 7.1):** Personally confirmed permanent owner authentication at `https://ayushlm.pages.dev/studio`, verified true total knowledge count ($99$ public records), and validated live Groq generative synthesis.
- [x] **Multi-Site Integration Suite & Reusable Widget (Task 7.2):** Built zero-dependency Graphite-themed embeddable widget (`ayushlm-widget.js`), interactive showcase (`index.html`), Node.js proxy server, Python standard-library client, and Cloudflare Worker serverless forwarder.
- [x] **Developer API Specification & Integration Contract (Task 7.3):** Authored standard OpenAPI 3.1.0 specification (`docs/developers/openapi.yaml`) and 25-section developer integration guide covering streaming SSE, error contracts, and code samples.
- [x] **CI/CD Pipeline & Pages Functions Regression Prevention (Task 7.4):** Implemented GitHub Actions CI workflow (`.github/workflows/ci.yml`) and controlled CD workflow (`deploy.yml`) with mandatory working directory enforcement (`--workspace=apps/web`) and post-deployment smoke probing (anti-405 checks).
- [ ] **Official AyushLM V1.0 Release Candidate & Documentation Handoff (Task 7.5):** Prepared release candidate branch `feat/v1-production-release`, updated operational runbooks, disaster recovery procedures, and comprehensive curriculum synthesis (Chapters 31–36) pending owner PR review and tagging.

