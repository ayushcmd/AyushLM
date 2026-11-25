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
