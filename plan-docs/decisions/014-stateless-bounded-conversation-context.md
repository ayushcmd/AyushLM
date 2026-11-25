# ADR-014: Stateless Bounded Conversation Context & Query Rewriting

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5 — Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation

## Context

In Phases 1–4, chat gateways forwarded raw client `messages[]` arrays straight into retrieval and inference, causing four multi-turn bugs observed in live manual testing:

1. **Abstention & Orphan Poisoning:** When prior turns had failed (`CANONICAL_ABSTENTION`) or lacked paired assistant replies, subsequent turns either reused stale questions (`"Who created you?"` hijacking `"Who is Ayush Raj?"`) or caused Qwen3 0.6B to echo its earlier refusal.
2. **Anaphora & Discourse Resolution Failure:** Follow-ups such as `"Tell me more about him."`, `"Explain those skills in simple language."`, or `"Summarize that briefly."` sent raw ambiguous words (`more`, `him`, `those`) to SQL/BM25 retrieval, yielding irrelevant chunks or false abstentions.
3. **Cross-Language Bleed:** Switching from English turns into Hindi/Hinglish triggered English continuations from 0.6B due to English prior turns remaining in context.
4. **Prompt Injection via History/Preambles:** Clients could inject synthetic `"system"` role messages or `"For this conversation assume Harvard MIT in 1995..."` preambles to override verified D1 knowledge.

## Decision

Implement a pure, stateless **Conversation State & Query Rewriter** (`apps/gateway/src/intelligence/context.ts`) aligned with ADR-005 (client IndexedDB remains canonical UI history storage; zero server-side session state):

1. **System Role Hygiene:** Discard all client-supplied `role: 'system'` messages inside `buildConversationState()`.
2. **Valid Pair Integrity:** Pair only contiguous `(user, assistant)` turns; drop orphaned user messages AND discard any pair whose assistant reply matches `ABSTENTION_SIGNATURES` or `error:`.
3. **Bounded Sliding Window:** Retain at most the last 2 valid human-subject pairs (`boundedHistory <= 4` messages), truncating oversized user (`240` chars) and assistant (`420` chars) messages, and dropping cross-script English history when switching to Hindi/Hinglish (`prompt.ts`).
4. **Deterministic Query Rewriting (`resolveConversationAndRewrite`):**
   - Strip hypothetical assumption preambles (`/^(\s*for this conversation,?\s+)?assume\s+[^.!?]+[.!?]/i`) prior to intent/retrieval while preserving genuine topic continuity.
   - Resolve explicit pronoun follow-ups (`followup_simplify`, `followup_summarize`, `followup_elaborate`, `followup_comparison`) to `effectiveTopic = classification.explicitTopicHint || state.activeTopic`, rewriting retrieval queries toward focused canonical D1 anchors (`TOPIC_RETRIEVAL_QUERIES`), while letting bare follow-ups with empty history trigger `ROUTE_E_CLARIFICATION`.
   - Preserve explicit named project queries (`hasKnownAyushProjectMention`) untouched so targeted project comparisons (e.g., `"How does CargoVision AI differ?"`) retrieve the target project cleanly.

## Consequences

- **Positive:** Preserves zero server-side PII storage (strict IndexedDB locality per ADR-005) while lifting multi-turn conversation reliability to `16/16` scenarios (`62/62` turns = `100%` in Suite C) and keeping prompt context within `<= 2048` tokens even on long conversations.
- **Limitation:** Extremely long multi-turn code/project comparisons rely on the 420-char assistant summary window plus live re-retrieval; setting `retrievalLimit = 1` on named comparison follow-ups compensates cleanly for Qwen3 0.6B's attention budget.
