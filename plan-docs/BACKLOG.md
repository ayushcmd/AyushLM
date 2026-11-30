# Backlog — Future Enhancements & Deferred Work

This backlog records non-critical enhancements, architectural improvements, and future ideas for **AyushLM** prioritized after the V1.0 release.

---

## V1.5 visual review

V1.5.0 Blue Glass Experience was published on 2026-11-28. Branding, theme, particles and direct startup are complete.

## V2.0 release closure

The final merged V2 identity and layout correction is deployed to Worker and Pages. Production browser/API checks passed. Owner physical-device microphone and real authenticated Studio acceptance, manual `v2.0.0` GitHub release publication, and subsequent Issue #10 closure remain open. See `v2-final-production-acceptance.md`.

## High Priority (Post-V1.0)
- **BL-01: Server-Sent Events (SSE) Streaming:** ~~Implement real-time streaming of generated tokens~~ **Completed (Phases 3–5)** — Implemented real-time OpenAI-compatible SSE streaming in `routes/chat.ts`, `StreamingResponseSanitizer` in `guardrails.ts`, and `ReadableStreamDefaultReader` + `AbortController` + TTFT telemetry in `apps/web`.
- **BL-02: SQLite Full-Text Search (FTS5):** Evaluate and enable D1 FTS5 virtual tables to upgrade keyword search to BM25-ranked full-text retrieval.
- **BL-03: Cloudflare Access / Zero Trust Auth:** Wrap the admin knowledge dashboard in Cloudflare Access email PIN or OAuth authentication.

---

## Medium Priority
- **BL-04: Hybrid Keyword + Vector Retrieval:** Explore Cloudflare Vectorize + Workers AI embeddings for semantic search if lexical retrieval falls short on synonym matching.
- **BL-05: Multi-Turn Conversation Memory:** Store conversation thread history in Cloudflare D1 with automatic context window sliding truncation.
- **BL-06: Automated Weekly Knowledge Backups:** Scheduled Worker cron trigger exporting D1 knowledge records to encrypted JSON in Cloudflare R2 bucket.

---

## Low Priority / Exploratory
- **BL-07: LoRA / QLoRA Fine-Tuning Module:** Hands-on study module exploring Parameter-Efficient Fine-Tuning (PEFT) on stylistic persona data.
- **BL-08: Model Size Comparison Study:** Formal benchmark comparing Qwen3 0.6B vs Qwen3 1.7B on CPU latency, accuracy, and memory pressure.
- **BL-09: Multi-Modal Capability Providers (Post-Phase 6 Roadmap):** Register `speech_to_text`, `text_to_speech`, `vision`, and controlled `search` providers inside `ProviderRegistry` cleanly behind typed `ProviderCapability` gates (`33-future-multimodal-architecture-roadmap.md`).


## V2 Phase 1 complete — owner-approved scope

Gemini 3.1 Flash-Lite is locally enabled after owner Free-tier/quota confirmation and successful generation/streaming. Live Groq/Gemini collaboration and fallback passed. The paired sample found no quality gain, so optional collaboration stays off locally. All 131 automated tests passed. Phase 1 is accepted with Groq and Gemini. Prepare PR #21 for owner merge approval after final verification. OpenRouter activation is deferred outside Phase 1 acceptance; retain its adapter until a free endpoint works under strict privacy and its downstream host is explicitly approved. See v2-phase1-acceptance-report.md. Revised three-phase issue text remains prepared in v2-issue-10-update.md.
