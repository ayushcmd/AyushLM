# 26 — Groq Integration & GPT-OSS Model Selection

> **Phase:** Phase 5B — Multi-Model Intelligence & Groq Integration  
> **Primary Source File:** [groq.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/groq.ts)

---

## 1. Zero-SDK Worker Adapter

`GroqInferenceProvider` implements `InferenceProvider` on pure Web Standard `fetch`, `AbortController`, and `ReadableStream` APIs with zero external SDK dependencies for clean Cloudflare Workers execution:
- **Chat Completions:** `POST https://api.groq.com/openai/v1/chat/completions`
- **Model Discovery Probe:** `GET https://api.groq.com/openai/v1/models` (`4,000 ms` timeout)
- **Active Free-Tier Models:**
  - `openai/gpt-oss-20b` — Default general conversation, humor, creative hypotheticals, everyday Q&A.
  - `openai/gpt-oss-120b` — Selected by `chooseGroqModelForQuery()` for complex architecture, deep comparisons, and intricate debugging/algorithmic prompts.

---

## 2. GPT-OSS Reasoning Normalization

`buildGroqRequestPayload()` prevents API 400 incompatibilities automatically:
1. Drops Ollama-specific parameters (`top_k`, `repeat_penalty`, `num_ctx`, `num_predict`, `think`).
2. Enables `stream_options: { include_usage: true }` during streaming so upstream token totals reconcile cleanly into D1 `provider_usage_counters`.
3. Enforces Groq's mutual exclusion between `reasoning_format` and `include_reasoning`: sends `reasoning_effort` (`'low'` or `'medium'`) paired with `include_reasoning` (if set) or `reasoning_format: 'hidden'` (never transmitting both).

---

## 3. Rate-Limit Telemetry & Secret Protection

`extractGroqRateLimitHeaders()` parses `retry-after`, `x-ratelimit-limit-*`, and `x-ratelimit-remaining-*` headers. Error normalization (`auth_error`, `rate_limit`, `timeout`, `server_error`, `network_error`, `invalid_request`) strictly excludes `GROQ_API_KEY` or `Authorization` headers from exceptions and telemetry logs.
