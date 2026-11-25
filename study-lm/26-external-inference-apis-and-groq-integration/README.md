# Chapter 26 — External Inference APIs, Groq Integration & Privacy Boundaries

> **Phase 5B Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [groq.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/groq.ts), [privacyPolicy.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/privacyPolicy.ts), [adminInference.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/routes/adminInference.ts)

---

## 1. Learning Objectives

1. Build zero-dependency OpenAI-compatible remote inference clients on Web Standards (`fetch`, `AbortController`, `ReadableStream`) suitable for Cloudflare Workers V8 isolates.
2. Understand model-specific API invariants on hosted `openai/gpt-oss-20b` & `120b` (parameter stripping, `stream_options`, mutually exclusive reasoning fields).
3. Contrast **Data-Retention Reality vs. Assumptions** and design fail-closed API privacy perimeters.

---

## 2. Hosted API Protocol Mechanics (`groq.ts`)

Running Groq via raw Web Standard `fetch` eliminates Node-only SDK bundle weight (`0 KB` external runtime dependency) and preserves strict compatibility with Edge Workers:

1. **Parameter Sanitization (`buildGroqRequestPayload`):** Ollama parameters (`num_ctx`, `num_predict`, `top_k`, `repeat_penalty`, `think`) are proprietary to Ollama/llama.cpp and can cause HTTP `400` errors on OpenAI-compatible endpoints.
2. **GPT-OSS Reasoning Controls:** `gpt-oss` reasoning models expose `reasoning_effort` (`'low' | 'medium' | 'high'`), while `reasoning_format` (`'hidden' | 'parsed' | 'raw'`) and `include_reasoning` (`true | false`) are **mutually exclusive**—sending both raises HTTP `400`.
3. **Header Telemetry Parsing (`extractGroqRateLimitHeaders`):** Upstream APIs broadcast live sliding capacities via `x-ratelimit-limit-requests`, `x-ratelimit-remaining-requests`, `x-ratelimit-limit-tokens`, `x-ratelimit-remaining-tokens`, and `retry-after`.

---

## 3. Fail-Closed Trust Boundaries & Data Retention Awareness

Sending personal documents across the public internet crosses a **trust boundary**:
- Default API terms often permit transient operational retention (e.g., up to 30 days on standard non-ZDR Groq tiers) unless Zero Data Retention (ZDR) is explicitly configured in the console.
- Therefore, **never assume zero data retention silently**. AyushLM locks:
  - `allowPrivateDataExternal = false` (locked from HTTP mutation; `PUT /v1/admin/inference/settings` with `allow_private_external: true` returns `HTTP 403 Forbidden`).
  - `allowPublicKnowledgeExternal = false` by default until explicit Owner opt-in in Studio.
- Before any message leaves for Groq, `sanitizeMessagesForExternalProvider()` replaces credential leaks (`aylm_*`, `gsk_*`, `ayush_sess_*`, `Bearer ...`) with `[REDACTED_CREDENTIAL]`.

---

## 4. Exercises & Interview Readiness

1. **Q:** Why must server APIs like `GET /v1/admin/inference` return `{ groq_configured: true, groq_key_status: 'configured' }` rather than even a masked prefix like `gsk_abc***`?  
   **A:** Revealing key prefixes narrows entropy search space, creates accidental log/screenshot exposure during screen sharing, and adds zero operational value compared to a clean boolean status.
2. **Exercise:** Check what happens in `GroqInferenceProvider` if upstream returns `401` with a JSON error string echoing the Authorization header—how does `normalizeHttpError()` prevent credential leakage?
