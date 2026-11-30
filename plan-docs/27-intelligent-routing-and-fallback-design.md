# 27 — Intelligent Routing & Bounded Single-Hop Fallback

> **Phase:** Phase 5B — Multi-Model Intelligence & Groq Integration  
> **Primary Source Files:** [router.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/router.ts), [fallback.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/fallback.ts), [responsePolicy.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/responsePolicy.ts)

---

## 1. Canonical Policy Tiers (`CanonicalPolicyRoute`)

While preserving legacy `route` identifiers for backward API compatibility, `planHybridResponse()` assigns every request a canonical policy tier:
- `ROUTE_A_DETERMINISTIC_FAST_PATH` (`<50ms`, zero LLM) — Identity meta-questions, greetings, prompt-injection defense, clarifications.
- `ROUTE_B_VERIFIED_FACT` (`<25ms–150ms`, zero LLM) — Structured D1 lookups and full/non-repeating portfolio inventory.
- `ROUTE_C_LOCAL_PERSONAL_RAG` — Local `ayushlm-v1` for private owner records, personal owner threads, and unapproved public personal RAG.
- `ROUTE_D_EXTERNAL_GROQ_RAG` — Groq GPT-OSS grounded synthesis strictly when zero private records/history exist AND owner explicitly opted in via Studio (`allow_public_knowledge_external`).
- `ROUTE_E_HELPFUL_UNCERTAINTY` (`<50ms`, zero LLM) — Friendly contextual uncertainty phrasing without fabricating unrecorded personal attributes.
- `ROUTE_F_GENERAL_CONVERSATION` — Casual banter, coding, math, physics, humor, and creative hypotheticals routed to Groq with automatic local fallback.

---

## 2. Routing Strategies (`RoutingStrategy`)

Controlled dynamically in Studio (`/studio/system`):
- `auto`: Deterministic bypass -> Private/unapproved local -> General conversation & opted-in complex public RAG on Groq -> single-hop fallback to Ollama.
- `prefer_qwen`: Prioritizes `ayushlm-v1` with optional privacy-safe fallback to Groq.
- `prefer_groq`: Routes eligible non-private queries to Groq while keeping private/restricted turns strictly local.
- `local_only`: Hard lock disabling all external provider network calls.

---

## 3. Bounded Single-Hop Failover & Uncorrupted Streaming

`executeWithFallback()` and `streamWithFallback()` attempt at most `[primary, fallback]` within aggregate request deadlines (`55s` non-streaming / `60s` streaming):
1. Re-validates `evaluateProviderPrivacyPolicy()` before contacting `fallback` so private data never leaks during recovery.
2. In SSE streaming (`streamWithFallback()`), failover occurs **only before the first visible token is emitted**. Post-first-token upstream drops emit `{ type: 'interrupted', errorMessage }` (`{ error: { type: 'interrupted_stream', retryable: true } }`), surfaced in the React UI with a clean **Retry** button without concatenating a second model's output.


## V2 Phase 1 unified execution — 2026-11-30

The existing registry, circuit breaker, fallback executor and D1 counters now serve Groq, Gemini and OpenRouter. Gemini and OpenRouter share a small fetch-based OpenAI-compatible adapter with fixed official destinations, configured model validation, cancellation, timeouts, usage normalization and fragmented SSE decoding. OpenRouter also pins an approved downstream host list, denies data collection and enforces zero prompt/completion pricing. The automatic free-model router is excluded.

Simple questions retain one generation or a deterministic answer. Explicit long review/debug requests may use draft → review → final. Complex design/comparison/correctness requests use an advanced Groq draft plus an independent candidate and final synthesis. Every attempt shares a three-call budget and 55-second deadline. Review and synthesis treat candidates as untrusted data. Only final output reaches the established response protocol. This is a selective heuristic policy. The six-question live comparison found no quality gain and higher latency; optional collaboration stays off locally.

A raw-history privacy check runs before every new-provider request, together with existing request classification and retrieved-context flags. Owner conversations, personal history, knowledge excerpts, credential patterns and uncertain classifications are excluded. A second scan covers intermediate drafts. New providers receive a general-only system persona. Their public-knowledge and private-data permissions are locked off in this phase. The general-only detector is deliberately conservative and can reject safe prompts. Existing Groq public knowledge authorization is independent.

Quota reservations use the existing provider-keyed minute/day rows and model aggregates, including internal calls and failures. New services fail closed if the quota store is absent or unavailable. No migration is required. Unknown usage on cancellation or failed requests retains a conservative reservation. Configured ceilings retain 10% headroom. Settings come from backend environment bindings and never from client-selected models or endpoints. Runtime flags are described in .env.example.

Provider availability is account- and time-dependent. Studio reports configured/enabled status, eligibility reasons, limits, observed usage/fallbacks/latency and the recent circuit error category. New-provider availability is unverified until an actual successful request in the current registry instance; successes remain recent for five minutes. Daily accounted usage uses provider-specific windows. Gemini uses midnight Pacific for its daily reset. The approved gemini-3.1-flash-lite model is enabled locally after owner tier/limit confirmation, with prefer_groq fallback and personal sharing locked off. OpenRouter remains disabled with its adapter retained. The owner approved completing Phase 1 with Groq/Gemini and deferring OpenRouter activation outside Phase 1 acceptance. Optional collaboration stays disabled by default. See v2-phase1-acceptance-report.md.

Official references checked on 2026-11-30 include [Gemini pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite), [Gemini OpenAI compatibility](https://aistudio.google.com/docs/openai), [OpenRouter free allowances](https://openrouter.ai/collections/free-models), [OpenRouter provider controls](https://openrouter.ai/docs/guides/routing/provider-selection), [downstream logging policies](https://openrouter.ai/docs/guides/privacy/provider-logging), and [Groq rate limits](https://console.groq.com/docs/rate-limits). Gemini free-tier content may be used to improve Google products. OpenRouter hosts have independent retention policies, so host approval remains required.
