# Report 54: Advanced Intelligence, Three-Provider Architecture & Streaming Markdown Upgrade

- **Date:** 2026-12-01
- **Branch:** `feat/advanced-intelligence-engine`
- **Base Commit:** `origin/main` (`bd9a43e`)
- **Author:** Ayush Raj (`ayushcmd`)

---

## 1. Executive Summary

This upgrade transforms AyushLM's conversational engine, provider orchestration, free-tier resilience, and frontend rendering across three specialized text providers (alongside the unchanged `gemini-3.8-live` voice architecture), resolving the failures identified in baseline production testing (`baseline_eval.json`) while maintaining `₹0/month` infrastructure operation and strict personal privacy boundaries.

---

## 2. Three-Provider Model Verification & Limits

| Role | Provider | Model ID | Verification Status | Operational Limits / Accounting | Privacy Default |
| --- | --- | --- | --- | --- | --- |
| General Intelligence & Reasoning | Google Gemini | `gemini-3.8-flash` | `GET /v1beta/models/gemini-3.8-flash` HTTP 200 (`1,048,576` input / `65,536` output); live `/openai/chat/completions` returned transient HTTP `503 UNAVAILABLE` ("high demand") | Free Tier; capped at `12 RPM`, `400 RPD`, `200,000 TPM`, `100,000 TPD` (with 10% headroom, Pacific reset) | Public KB disabled by default (`GEMINI_ALLOW_PUBLIC_KNOWLEDGE=false`) |
| Personal Knowledge & Analysis | Groq Cloud | `openai/gpt-oss-120b` | Live HTTP 200 verified (`2,141 ms` probe; `18` live eval turns) | Free Tier `30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD` (UTC midnight reset, 10% headroom = `7,200 TPM`) | Owner-approved public knowledge (`GROQ_ALLOW_PUBLIC_KNOWLEDGE=true`), zero private data |
| Independent Fallback Inference | Cloudflare Workers AI | `@cf/zai-org/glm-4.7-flash` | Verified in `wrangler ai models --json` (`131,072` ctx, `$0.0605/1M` in, `$0.40/1M` out) + live fallback HTTP 200 (`Q18`, `Q19`) | `10,000` free neurons/day (`9,000` safe ceiling with 10% headroom, UTC `00:00` reset); Zero Data Retention / No Model Training | Public KB disabled by default (`WORKERS_AI_ALLOW_PUBLIC_KNOWLEDGE=false`) |
| Native Live Voice (Unchanged) | Google Gemini Live | `gemini-3.8-live` | Architecture and safeguards preserved intact | `6 RPM`, `100 RPD`, `50,000 TPM`, `100,000 TPD` (`300s` max, `30s` idle) | Isolated voice consent & scope flags |

---

## 3. Root Causes Resolved (Failures A–G & UI Defects)

1. **Failure A — False Professional Abstention (`Q4`, `Q10`, `Q21`):** Evaluative tokens (`hire`, `weaknesses`, `points`, `best`) previously entered `topicalTokens` and failed `RetrievalEngine` topical discrimination. Added `personal_evaluation` intent, discourse modifier filtering, and evidence-grounded evaluation instructions.
2. **Failure B — Ignored Requested Quantity (`Q6`, `Q15`, `"3 short punchlines"`):** `projectInventory.ts` / `directAnswer.ts` intercepted ranking and counted queries with a full 13-project catalog dump containing raw editorial notes (`confirm the canonical name`). Bypassed inventory dumps when `requestedCount`, `asksProjectSelectionOrRanking`, or `mentionsAyushInHumor` applies, and stripped full editorial note sentences at retrieval time (`retrieval/context.ts`).
3. **Failure C — Humor & Context Loss (`Q7`, `Q12`, `Q15`, `Q17`):** Expanded `humor_request` with `mentionsAyushInHumor` (`poke fun`, `mock`, `roast`) plus `buildRetrievalContext` & `boundedHistory` continuity across languages (`EN`/`HI`/`Hinglish`).
4. **Failure D — Platform Provenance Hallucination (`Q8`):** Added `isPlatformArchitectureQuestion` and deterministic `[Platform Identity & Architecture Fact]` injection stating clearly that AyushLM is an orchestration platform, not a custom pre-trained foundational LLM.
5. **Failure E — Multi-Part Compound Vetoes (`Q11`):** Scoped `missingAllUngroundedMarkers` in `RetrievalEngine` so undisclosed attributes (salary) no longer suppress independently verified records (IIT Patna education, AuthBridge internship).
6. **Failure F — Streaming Heading Newline Collapse & Premature Truncation:** Removed `.trim()` inside `stripUngroundedBirthplaceClaims()` so `StreamingResponseSanitizer` preserves `\n\n` after Markdown headings/titles; tuned output token caps (`1500–2400`) alongside conservative pre-reservation (`min(maxTokens, 650)`) and D1 pre-stream factual fallback on local TPM saturation.
7. **Failure G — Frontend Markdown, Streaming Code & Mobile Clearance:** Added zero-dependency XSS-safe `apps/web/src/utils/markdown.tsx` (GFM tables with `<br />` cell rendering, nested lists, headings, blockquotes, horizontal rules, safe `http/https/mailto` links, Copy-enabled streaming code blocks), adaptive `MessageItem` widths across all 7 `/embed` palettes, `/embed` mobile top-padding above the floating New Chat button, and 3-provider `StudioSystem.tsx` controls & neuron telemetry.

---

## 4. Before / After Live Evaluation Summary

- **Machine-Readable Dataset:** [before-after-21q-comparison.json](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/evaluation/before-after-21q-comparison.json)
- **Before (Production `https://ayushlm.pages.dev`):** Q4 abstained, Q5 hallucinated NGO/logistics work, Q6/Q15 dumped 13 projects + editorial note leak, Q8 falsely claimed Ayush trained AyushLM himself, Q10/Q11/Q21 falsely abstained, Q12 gave a generic non-project roast, Q18 truncated mid-code, and tables/code lacked full Markdown rendering.
- **After (Local 3-Provider Gateway `http://127.0.0.1:8787`, `EVAL_DELAY_MS=7500`):**
  - `21 / 21` HTTP `200` responses with **zero empty errors** (`Q1`–`Q21`).
  - General queries auto-attempted `gemini-3.8-flash` primary -> seamlessly failed over on transient Google HTTP `503` to `openai/gpt-oss-120b` (`Q1`, `Q13`) and Cloudflare Workers AI `@cf/zai-org/glm-4.7-flash` (`Q18` full NumPy Transformer Attention code, `Q19` in prior burst run), demonstrating live cross-provider fallback across all 3 providers.
  - Personal bursts hitting Groq's `7,200 TPM` free-tier safety margin pre-stream (`Q6`, `Q11`, `Q12`, `Q17` at rapid cadence) automatically served verified D1 deterministic summaries (`d1-fallback`) without hallucinating or leaking private records.
  - Unseen paraphrase suite (`extended_eval.json`): recruiter hiring verdict (`3,879 ms`), top 2 AI projects (`2,977 ms`, exact count `2`), Vite vs Webpack table (`5,142 ms`), and 3-punchline portfolio roast (`2,386 ms`, exact count `3`) all routed and formatted accurately.
- **Browser UI Visual Verification:** Desktop (`1280x800`) Markdown comparison table (`0` literal `<br>`, `719.73px` bubble, `0px` page overflow) and Mobile `/embed?theme=light` (`390x844`, `~21.6px` clearance below New Chat button, Python code block Copy header, `0px` overflow) captured in [upgraded-desktop-markdown-table.png](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/upgraded-desktop-markdown-table.png).
