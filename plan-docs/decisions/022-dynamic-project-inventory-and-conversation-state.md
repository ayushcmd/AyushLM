# ADR-022: Dynamic D1 Project Inventory & Non-Repeating Entity Continuity

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5B — Intelligent Multi-Model Routing, Groq Integration & Natural Conversational Intelligence

## Context

Manual Phase 5A review uncovered two severe portfolio retrieval bugs (`Failure A` and `Failure B`):
1. Queries like *"I want in points of his projects detailed summary"* matched `followup_summarize` (due to `'his'` + `'summary'`) before domain classification, collapsing into a generic biography overview or clipping at 4 brief sentences.
2. Follow-ups like *"what about other projects"* omitted `'Ayush'`/`'his'`, misrouting into general LLM generation where Qwen3 fabricated fake Apache Kafka and TensorFlow projects—or repeated previously presented items.

## Decision

Implement **`projectInventory.ts`** and **`conversationState.ts`** integrated with `intent.ts` and `router.ts`:

1. **Zero-Hardcoding D1 Catalog Loading:** `loadAuthorizedProjects()` dynamically queries active authorized `Projects > ...` (`13` flagship records) and `Additional projects and documentation repositories > ...` (`25` additional records) directly from Cloudflare D1 (`38` total verified projects in current DB), eliminating static hardcoded project lists.
2. **Intent Precedence Fix:** Explicit project/domain nouns and `detailed` format requests block premature `followup_summarize` capture; `wantsOtherProjects` and `hasOrdinalProjectRef` resolve cleanly into `personal_projects` with `needsHistoryResolution: true`.
3. **Untruncated History Scanning:** `analyzeProjectConversationProgress()` scans full untruncated assistant turns (avoiding 420-char prompt-truncation blindness) to track `mentionedProjectIds` and `orderedPresentedProjects`, and `buildDynamicProjectsAnswer()` excludes covered IDs on `"what about other projects"`, avoids spoiling unpresented repo titles inside Turn 1 teaser cues, and reports honest portfolio exhaustion cleanly once all documented projects have been covered.

## Consequences

- **Positive:** Turn 1 returns all `13` flagship projects cleanly without clipping; Turn 2 returns the `25` additional repositories without duplicating Turn 1 or hallucinating; Turn 3 reports complete `38`-repo coverage honestly; ordinal follow-ups (*"explain the second project technically"*) resolve the exact #2 project (`Dollar Hegemony`).
