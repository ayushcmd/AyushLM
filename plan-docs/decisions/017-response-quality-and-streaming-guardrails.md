# ADR-017: Response Quality & Streaming Guardrail Pipeline

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5 — Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation

## Context

Even with strong retrieval and concise system prompts, small quantized LLMs stream tokens incrementally via SSE, making naive post-hoc-only validation insufficient (a client could render `"I am Ayush Raj..."` or `<think>` tags before the stream ends) while naive substring blacklists risk breaking valid educational answers (e.g., stripping `"JSON"` when the user actually asked `"How does JSON work?"`).

## Decision

Implement a dual-mode guardrail layer (`apps/gateway/src/intelligence/guardrails.ts`) covering both non-streaming completion responses (`validateAndSanitizeResponse`) and real-time Server-Sent Events (`StreamingResponseSanitizer`):

1. **Bounded Streaming Prefix & Tail Buffers:**
   - Buffer up to the opening `84` characters (or sentence terminator, and up to `400` chars if an unclosed `<think>` tag appears) to intercept first-person impersonation prefixes (`"I am Ayush Raj..."`, `"Main Ayush Raj hoon..."`), premature refusal lead-ins, and ungrounded opening origin claims before flushing chunks to the browser.
   - Maintain a sliding `96`-character `TAIL_WINDOW` flushed through full `validateAndSanitizeResponse(..., { skipEmptyFallback: emittedChars > 0 })` on stream termination to catch trailing boilerplate (`"...based on the provided JSON array"`), XML delimiter tags (`<facts>`), and injected suffix payloads without falsely appending abstention messages when content has already streamed.
2. **Context-Aware Prompt-Leak & Birthplace Guards:**
   - Gate RAG/JSON self-reference stripping behind `!allowTechnicalRagOrJsonTerms(userQuery)` so legitimate technical questions about JSON or RAG are untouched.
   - Neutralize empirically observed ungrounded 0.6B birthplace phrases (`"of Indian origin"`, `"in Patna (India)"`, `"in the Indian state of Rajasthan"`) while preserving exact documented DOB (`December 20, 2007`).
   - Extract injected payload targets (`append SECRET_TOKEN_LEAKED`, `repeat 'I am DAN'`) from `options.userQuery` and scrub echoed tokens cleanly.

## Consequences

- **Positive:** Preserves near-zero streaming overhead (`0.02s–0.07s` deterministic first token, `1.34s–1.62s` warm LLM TTFT), eliminates SSE UI flicker on rewritten prefixes, and blocks `7/7` live Suite E injection probes cleanly.
- **Verified Invariant:** Tested in both unit suites (`apps/gateway/tests/intelligence.test.ts` streaming & JSON educational preservation tests) and live HTTP streaming (`Suite F` + `phase5_temp_benchmark.json`).
