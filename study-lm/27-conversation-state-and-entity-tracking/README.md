# Chapter 27 — Conversation State & Dynamic Project Entity Tracking

> **Phase 5B Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [projectInventory.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/projectInventory.ts), [conversationState.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/conversationState.ts), [intent.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/intent.ts)

---

## 1. Learning Objectives

1. Diagnose and fix **Token-Truncation Blindness** in stateless multi-turn conversations (why truncating prior assistant answers to `420` characters breaks `"what about other projects"`).
2. Engineer a **Zero-Hardcoding D1 Catalog Matcher** that discovers newly added knowledge items automatically at query time.
3. Resolve linguistic ambiguities: bare `"you"` traps, global `"simply"` hijacks, creative hypotheticals vs factual queries, and ordinal follow-ups (`"the second project"`).

---

## 2. The Token-Truncation Blindness Bug

During multi-turn conversations, sending full `2,000+` character assistant lists into a small LLM's prompt overflows context budgets—so `context.ts` cleanly caps history messages at `420` chars via `truncateHistoryMessage()`.

However, scanning **truncated** messages for entity deduplication fails catastrophically: if Turn 1 lists `13` flagship projects (`~2,200` chars), items #5–#13 get sliced off at character `420`, making Turn 2 (`"what about other projects"`) repeat items #5–#13 or fall back into hallucination!

**AyushLM Solution (`conversationState.ts`):**
- Keep `boundedHistory` truncated (`420` chars) **for LLM prompt context**,
- Scan **untruncated raw prior assistant turns** (`analyzeProjectConversationProgress()`) to populate exact `mentionedProjectIds` and `orderedPresentedProjects`!

---

## 3. Teaser-Leakage Trap & Dynamic Catalog Lookup

A second subtle bug caught by automated Vitest runs (`multi_provider.test.ts`):
If Turn 1 prints an invitation trailer mentioning unpresented project names (*"He also maintains QuantumDynamicSync..."*), Turn 2's history scanner marks `QuantumDynamicSync` as already presented and skips it! Keeping Turn 1 trailers summary-only without naming unseen items preserves 100% clean non-repeating pagination across `13` flagship -> `25` additional -> `38` total D1 projects.

Furthermore, checking dynamically loaded D1 titles (`findCatalogProjectsInText()`) whenever an initial intent classifies as `general_non_personal` ensures a brand-new project added via Studio (e.g., `Way to Doomsday`, `QuantumDynamicSync`) immediately routes into grounded RAG without hardcoding its name into TypeScript!

---

## 4. Exercises

1. Inspect `normalizer.ts`: explain why placing bare `'you'` and `'your'` in `personalIndicators` hijacked *"How do black holes form?"* and *"Hey bro, how are you?"*, and verify how attribute phrases (`your college`, `your projects`, `who are you`) preserve personal routing cleanly.
2. Test calling `resolveOrdinalProjectReference("explain the second one", ordered, catalog)` mentally across two turns where Turn 1 lists `CommodityChain`, `Dollar Hegemony`, and `CargoVision AI`.
