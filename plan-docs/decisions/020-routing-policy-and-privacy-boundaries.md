# ADR-020: Intelligent Multi-Model Routing & Fail-Closed External Privacy Boundary

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5B — Intelligent Multi-Model Routing, Groq Integration & Natural Conversational Intelligence

## Context

Introducing an external API provider alongside personal D1 datasets creates a structural exfiltration risk unless routing policy and privacy filtering are enforced architecturally before payload construction—even under fallback or retry conditions.

## Decision

Formalize canonical routing tiers (`CanonicalPolicyRoute` in `apps/gateway/src/intelligence/responsePolicy.ts`) paired with a mandatory privacy gate (`apps/gateway/src/intelligence/privacyPolicy.ts`):

- **Six Policy Tiers:**
  - `ROUTE_A_DETERMINISTIC_FAST_PATH` (`<25ms`, zero LLM) — Identity meta-questions, greetings, prompt-injection defense, clarifications.
  - `ROUTE_B_VERIFIED_FACT` (`<25ms`, zero LLM) — Live D1 extractors & complete project inventory/non-repeating portfolio tracking.
  - `ROUTE_C_LOCAL_PERSONAL_RAG` — Local `ayushlm-v1` (`qwen3:0.6b`) for private owner knowledge, owner personal conversation history, and unapproved public D1 RAG.
  - `ROUTE_D_EXTERNAL_GROQ_RAG` — Groq GPT-OSS grounded synthesis **only** when zero private records exist, `allowPublicKnowledgeExternal` is explicitly enabled by the owner, and zero prior personal/private turns appear in history.
  - `ROUTE_E_HELPFUL_UNCERTAINTY` — Warm honest uncertainty phrasing (`formatHelpfulUncertainty()`) for missing or scope-restricted personal facts.
  - `ROUTE_F_GENERAL_CONVERSATION` — General technical/math/coding, casual chat (`casual_chat`), humor/roasts (`humor_request`), and clearly framed creative hypotheticals (`creative_hypothetical`) routed cleanly to Groq when eligible or local Ollama otherwise.
- **Fail-Closed Defaults:** `GROQ_ALLOW_PRIVATE_DATA=false` and `GROQ_ALLOW_PUBLIC_KNOWLEDGE=false`. `PUT /v1/admin/inference/settings` explicitly returns `403 Forbidden` if a caller attempts `allow_private_external: true`.
- **Credential Scrubbing:** `sanitizeMessagesForExternalProvider()` redacts `aylm_*`, `gsk_*`, `ayush_sess_*`, and `Bearer` patterns before external transmission.

## Consequences

- **Positive:** Private records (`schoolMarks`, owner personal threads) are mathematically prevented from crossing onto Groq under every routing mode (`auto`, `prefer_groq`, `prefer_qwen`, `local_only`) and fallback path.
