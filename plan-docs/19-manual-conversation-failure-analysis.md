# Phase 5: Manual Conversation Failure Analysis (9+1 Root Cause Audit)

- **Document ID:** `plan-docs/19-manual-conversation-failure-analysis.md`
- **Phase:** Phase 5 — Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation
- **Date:** 2026-11-25
- **Scope:** Root-cause forensic audit of every defect observed during Ayush Raj's Phase 4 manual browser testing (`feat/studio-frontend`), screenshot diagnostics, and Phase 5 verification.

---

## 1. Executive Summary

Prior to Phase 5, unit tests (`39/39`) and isolated retrieval scripts looked healthy, yet Ayush Raj's real multi-turn browser testing uncovered severe conversational failures: greetings triggered `HTTP 400`, `"Who are you?"` and `"Who created you?"` abstained, `"more about ayush"` returned `I do not have that information about Ayush Raj yet.`, Hindi `"आयुष राज कौन हैं?"` produced nonsensical Devanagari transliterations, Hinglish project queries (`"Ayush ke projects..."`) broke into `"I am Ayush Raj"`, and Regenerate duplicated user/assistant bubbles.

Phase 5 systematically reproduced all **9 manual conversation turns + 1 follow-up (`"more about ayush"`)** plus frontend persistence under controlled inspection (`apps/gateway` + Miniflare D1 + Ollama `ayushlm-v1`), isolated each root cause in source code, and resolved all 10+1 cases to `100%` verified pass (`Suite C scen-01` & `scen-02` + live Chromium verification at `http://localhost:5173/`).

---

## 2. Root Cause Taxonomy (Before vs. After)

| Turn | User Prompt | Pre-Phase 5 Failure Mode | Root Cause in Codebase | Phase 5 Structural Fix | Verified Phase 5 Route & Outcome |
|---|---|---|---|---|---|
| **Turn 1** | `"Hi"` | Initially HTTP `400` in client; later fell into weak RAG / generic response | Missing `/v1/chat/completions` client route initially (hotfixed in `0a0f0d6`) + no Route A greeting classifier | Explicit `greeting` intent -> `ROUTE_A_ASSISTANT_IDENTITY` (`config.ts`) | **Route A** (`~0.03s`–`0.24s`), concise AyushLM greeting |
| **Turn 2** | `"Who are you?"` | Abstained: *"I do not have that information about Ayush Raj yet."* | Pronoun `you` had no AI entity model; personal D1 only describes human Ayush Raj | Separated `APPLICATION_IDENTITY` (`config.ts`) + `assistant_identity` intent (`intent.ts`) | **Route A** (`~0.04s`–`0.07s`), explains AyushLM V1.0 (not Ayush Raj) |
| **Turn 3** | `"Who created you?"` | Abstained or leaked prior turn | Assistant creator query treated as unknown personal attribute | `assistant_creator` intent (en, hi, hinglish, mixed) -> `ROUTE_A_ASSISTANT_IDENTITY` | **Route A** (`~0.04s`–`0.07s`), states Ayush Raj (`ayushcmd`) |
| **Turn 4** | `"Who is Ayush Raj?"` | Poisoned by previous abstentions or orphaned `user` messages | Failed prior assistant abstentions left orphan `"Who created you?"` / refusal bias in context; plus 0.6B invented *"Indian origin / Patna (India) / Rajasthan"* | `buildConversationState()` drops `CANONICAL_ABSTENTION` pairs & assistant-identity turns; `prompt.ts` + `guardrails.ts` strip fabricated birthplaces | **Route C** (`~4.0s`–`13.1s` browser full stream), accurate third-person bio + 3 citations |
| **Turn 5** | `"Tell me more about him."` | Abstained or repeated Turn 4 verbatim | Pronoun `him` + keyword `more` sent unrewritten to SQL/IDF retrieval; Turn 4 echoed via history | `followup_elaborate` + `resolveConversationAndRewrite()` rewrites to personality/internship/principles; `prompt.ts` avoids verbatim repetition | **Route C**, expands on Ambivert personality, AuthBridge internship & principles |
| **Turn 6** | `"What are his technical skills?"` | `13s–24s` slow decoding or Markdown table loss | 11-row Markdown table streamed token-by-token through 0.6B at `maxTokens` cap | Route B `tryBuildDirectVerifiedAnswer()` dynamically parses `technical-technical-skills` Markdown table from live D1 | **Route B** (`~0.08s`–`0.12s`), complete 11-category list + 1 citation |
| **Turn 7** | `"Explain those skills in simple language."` | Polluted by adjacent project chunks or overly dense jargon | Missing `followup_simplify` rewrite to `technical_skills` + distractor chunks (`limit: 3`) | `followup_simplify` sets `retrievalLimit = 1`, `targetMaxTokens = 216`, beginner-friendly bullet style | **Route C**, 4 clear beginner categories |
| **Turn 8** | `"आयुष राज कौन हैं?"` | Abstained or generated Hindi word-salad | Hindi subject `आयुष`/`राज` absent from anchors; 0.6B hallucinated Devanagari transliterations | Devanagari anchors added (`normalizer.ts`); Route B dynamic D1 Hindi bio overview (`directAnswer.ts`) | **Route B** (`~0.09s`–`0.16s`), clean Devanagari summary + 3 citations |
| **Turn 9** | `"Ayush ke projects ke baare mein batao."` | First-person impersonation (*"I am Ayush Raj"*) or *"JSON array above"* leak | `<facts>` prompt formerly referenced `"JSON array"`; 0.6B slipped into 1st-person voice; no Hinglish stopword normalization | Route B D1 portfolio extractor (`directAnswer.ts`) + Hinglish normalization + `<facts>` XML tags + `guardrails.ts` voice scrubber | **Route B** (`~0.14s`–`0.39s`), 3rd-person bullet list + 4 citations |
| **+1 Turn** | `"more about ayush"` | Abstained (`I do not have that information...`) | `more` treated as mandatory content keyword instead of discourse modifier (`DISCOURSE_MODIFIERS`) | `DISCOURSE_MODIFIERS` excludes `more`; `isOverviewOrElaborate` maps `"more about ayush"` -> `personal_overview` | **Route C** (`Suite C scen-02`), rich third-person biography |

---

## 3. Additional Frontend & Evaluation Bugs Uncovered in Phase 5

1. **Duplicate User Bubbles on `Regenerate` (`apps/web/src/context/ChatContext.tsx`):**
   - Previously, regenerating could append a duplicate user turn on error retry and failed to remove the prior assistant message ID from IndexedDB (`ayushlm_chat_v1`), causing stale duplicate assistant bubbles to reappear after `F5` reload (`observed live in Browser E2E step 19 -> fixed by db.deleteMessage() and verified in step 66`).
2. **UI-Blocked Stream Parameter Drop (`apps/web/src/api/client.ts` & `StudioPlayground.tsx`):**
   - Gateway `/v1/chat/completions` accepted `temperature` and `max_tokens`, but the web client and Playground omitted forwarding custom slider overrides. Fixed and unit-tested (`chat_security.test.tsx`).
3. **Devanagari `\b` Word Boundary Trap (`apps/gateway/src/intelligence/directAnswer.ts`):**
   - JavaScript `RegExp` word boundaries `\b` only recognize ASCII `[A-Za-z0-9_]`. Wrapping `\bसुपरहीरो\b` caused `d-hi-05` (*"आयुष राज का पसंदीदा सुपरहीरो कौन है?"*) to fail Route B lookup and fall back to Qwen3 0.6B (`"बेटाने"`). Fixed by removing `\b` around all Unicode Devanagari patterns.
4. **Negative Placeholder Stub in Contact Record (`b-unk-02` / `d-mx-06`):**
   - Live D1 record `technical-contact-and-professional-links` contains the explicit string `"- Phone and other contact details: not established."`, which matched the keyword `phone` on unknown phone number queries and pushed them to Route C instead of Route D abstention. Fixed in `engine.ts`.

---

## 4. Visual Evidence

Verified live browser capture after all backend and IndexedDB persistence fixes (`http://localhost:5173/`, `1280x800`, 0 console errors, 0 HTTP errors, expanded 4 Grounded References):

![Phase 5 Desktop Persisted Chat Verification](../screenshots/phase5-desktop-persisted-chat.png)
