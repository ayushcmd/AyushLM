# ADR-023: Groq-Only V1.0 Production Generative Architecture

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure

## Context

Phase 5B introduced a multi-provider abstraction (`ProviderRegistry`, `GroqInferenceProvider`, `OllamaProvider`, single-hop `fallback.ts`). Deploying the local `qwen3:0.6b` / `llama.cpp` container onto Google Cloud Run hit upfront payment-verification blockers and contradicted the owner's strict zero-monthly-cost constraint. Live API verification confirms Groq Cloud provides `openai/gpt-oss-20b` and `openai/gpt-oss-120b` under a zero-cost Free tier (`30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD`, `131,072` context length).

## Decision

1. **Standardize Active Generative Inference on Groq Cloud:** For AyushLM V1.0 production, Groq is the sole active generative LLM provider (`OLLAMA_ENABLED=false` in production, `INFERENCE_ROUTING=groq_only` / D1 `routing_mode='prefer_groq'`, `ollama_enabled=0`).
2. **Model Tiering & Gateway Compatibility:** Preserve the canonical external OpenAI-compatible router model ID `ayushlm-v1`. Route standard general chat and lightweight approved public RAG to `openai/gpt-oss-20b`, while dynamically promoting complex reasoning, multi-document comparisons, architectural deep-dives, and non-English generative turns to `openai/gpt-oss-120b`.
3. **Preserve Deterministic Fast Paths & Single-Hop Model Fallback:** Keep Route A (identity/refusals), Route B (D1 verified direct answers & project inventory), and Route E (clarity/uncertainty) deterministic at `$0` external token cost. Within Groq, allow pre-first-token single-hop retry onto the alternate GPT-OSS model for model-specific transient failures, while strictly aborting retries on shared `auth_error`, `rate_limit` (HTTP 429), or `network_error`.

## Consequences

- **Positive:** Eliminates GCP billing/Docker ops complexity; improves response quality and multilingual fluency over `0.6B` quantization; lowers Cloudflare Workers CPU load.
- **Trade-Off:** Introduces an external cloud API dependency capped at `30 RPM / 1,000 RPD / 8k TPM / 200k TPD` on the free tier, handled cleanly via atomic D1 reservation (`provider_usage_counters`) and `Retry-After` responses.
