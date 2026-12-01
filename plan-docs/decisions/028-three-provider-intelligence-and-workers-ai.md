# ADR-028: Three-Provider Text Intelligence Architecture, Workers AI Fallback & Rich Markdown UI

- **Status:** Accepted  
- **Date:** 2026-12-01  
- **Branch:** `feat/advanced-intelligence-engine`  
- **Owner:** Ayush Raj (`ayushcmd`)

## Context

Production baseline evaluation across 21 representative queries exposed structural limitations in AyushLM's prior single-cloud-provider + rigid deterministic-routing pipeline:

1. Evaluative queries (`Why should I hire him?`), weakness/growth questions, and light humor (`roast Ayush based on his projects`) triggered false abstentions, generic refusals, or generic non-project roasts due to strict topical token filtering and narrow general-conversation regexes.
2. Counted or ranking project queries (`Tell me about his three best AI projects.`, `Uske projects mein sabse impressive konsa hai aur kyu?`) fell into the 13-project deterministic inventory dump and surfaced an internal editorial note (`confirm the canonical name`).
3. Cross-language multi-turn conversations erased English context on Hindi/Hinglish follow-ups, and an assertion that Ayush trained AyushLM himself appeared when answering model-provenance questions.
4. `gemini-3.8-flash` (general reasoning) and `@cf/zai-org/glm-4.7-flash` (Cloudflare Workers AI native `[ai]` binding) were not yet unified alongside `openai/gpt-oss-120b` under a three-provider routing & neuron-aware free-tier quota architecture.
5. `StreamingResponseSanitizer` collapsed newlines after headings inside partial prefix buffers, and the frontend `MessageItem` lacked tables, headings, nested lists, blockquotes, horizontal rules, safe link parsing, and streaming-safe code blocks.

## Decision

1. **Three-Provider Free-Tier Text Architecture (plus unchanged Live Voice):**
   - **Google Gemini (`gemini-3.8-flash`)**: Primary for general conversation and complex general reasoning (`12 RPM / 400 RPD / 200K TPM / 100K TPD`, Pacific midnight reset, public knowledge sharing disabled by default).
   - **Groq Cloud (`openai/gpt-oss-120b`)**: Primary for verified personal knowledge synthesis, recruiter/profile analysis, and reasoning (`30 RPM / 1000 RPD / 8000 TPM / 200K TPD`, UTC midnight reset, owner-approved public knowledge).
   - **Cloudflare Workers AI (`@cf/zai-org/glm-4.7-flash` via native `[ai] binding = "AI"`)**: Independent fallback inference (`10,000` free neurons/day with 10% headroom safety ceiling = `9,000` neurons, UTC 00:00 reset, Zero Data Retention / No Model Training per Cloudflare docs, public knowledge sharing disabled by default).
   - **Live Voice (`gemini-3.8-live`)**: Preserved completely unchanged.

2. **Context-Aware Hybrid Intelligence:**
   - Added `personal_evaluation`, `secondaryIntents`, `requestedCount`, `requestedFormat: 'table'`, `asksProjectSelectionOrRanking`, `isPlatformArchitectureQuestion`, and `mentionsAyushInHumor` in `intent.ts`.
   - Bypassed full inventory dumps whenever counts, rankings, or evaluative criteria are requested.
   - Restricted UNGROUNDED marker vetoes in `RetrievalEngine` when explicit multi-part queries also carry independent verified domains (e.g., CGPA & AuthBridge internship alongside undisclosed salary).
   - Injected crisp `[Platform Identity & Architecture Fact]` boundaries and sanitized editorial notes at retrieval time.

3. **Quota-Safe Orchestration, Streaming Safety & Rich UI:**
   - Extended D1 schema via additive migration `0005_three_provider_quotas.sql` (`neurons_used`, per-provider enable/public toggles, `workers_ai_daily_neuron_limit`).
   - Added `estimateWorkersAiNeurons` (`5.5 neurons / 1K input tokens` and `36.36 neurons / 1K output tokens`) with atomic D1 reservation/reconciliation and pre-stream D1 factual fallback if all external providers are temporarily unavailable for verified `ROUTE_C_GROUNDED_RAG` queries.
   - Fixed `stripUngroundedBirthplaceClaims` trailing whitespace trimming so partial SSE prefix flushes never swallow heading newlines.
   - Built a zero-dependency XSS-safe `MarkdownMessage` component integrated across all Adaptive Glass `/embed` themes and upgraded `StudioSystem.tsx` for 3-provider telemetry and controls.

## Consequences

- Zero monthly hosting/API cost preserved across Gemini Free Tier, Groq Free Tier, Cloudflare Workers/D1 Free Tier, and Workers AI `10,000` neurons/day allowance.
- Private knowledge remains strictly excluded from all external providers; public personal excerpts stay restricted to owner-approved providers (`groq` by default; `gemini` and `workers_ai` locked off until explicitly approved).
- All 16 previously failing intelligence, formatting, and fallback paths are covered by deterministic gateway + frontend unit tests without duplicating mid-stream partial answers.
