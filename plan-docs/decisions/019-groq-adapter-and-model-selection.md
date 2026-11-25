# ADR-019: Hosted Groq Text Inference Adapter & GPT-OSS Model Selection

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5B — Intelligent Multi-Model Routing, Groq Integration & Natural Conversational Intelligence

## Context

General coding, mathematical reasoning, creative hypotheticals, casual warmth, and long-form synthesis exceed the capacity envelope of local `Qwen3 0.6B` (`ayushlm-v1`) on 8 GB RAM CPU hardware. Hosted Groq text inference provides free-tier access to OpenAI open-weight `openai/gpt-oss-20b` (default high-speed general/conversational) and `openai/gpt-oss-120b` (complex coding/architecture) over an OpenAI-compatible HTTP endpoint (`https://api.groq.com/openai/v1/chat/completions`).

## Decision

Implement a dependency-free Web Standard `fetch` + Web Streams adapter (`apps/gateway/src/inference/groq.ts`, **`GroqInferenceProvider`**) compatible with Cloudflare Workers:

1. **Zero-SDK Adapter:** Uses native `fetch` and `AbortController` timeouts rather than Node-specific client SDKs to minimize bundle size and avoid Worker runtime shims.
2. **GPT-OSS Parameter Normalization:** `buildGroqRequestPayload()` strips Ollama-only parameters (`top_k`, `repeat_penalty`, `num_ctx`, `num_predict`, `think`), sets `reasoning_effort` (`low` or `medium`), and strictly enforces Groq's mutual exclusion between `reasoning_format` and `include_reasoning`.
3. **Header & Stream Parsing:** Extracts `retry-after`, `x-ratelimit-limit-*`, and `x-ratelimit-remaining-*` headers via `extractGroqRateLimitHeaders()` and consumes SSE chunks safely across chunk boundaries while emitting `usage` totals.
4. **Secret Hygiene:** Reads `GROQ_API_KEY` exclusively from `apps/gateway/.dev.vars` (local) or Wrangler encrypted Secrets (production), never logging or returning credentials in errors or `/v1/admin/inference`.
5. **Data Retention Awareness:** Never assumes Zero Data Retention (ZDR) is enabled by default; defaults to blocking personal/public D1 records until explicit owner opt-in after verifying Groq Console Data Controls.

## Consequences

- **Positive:** Elevates general conversation, creative ideation, and coding quality from sub-1B limits to full modern LLM capability cleanly while keeping deterministic/private workloads locally hosted.
- **Trade-off:** Remote network round-trips (~750–2,000 ms) depend on external availability and free-tier quotas, mitigated by single-hop local fallback.
