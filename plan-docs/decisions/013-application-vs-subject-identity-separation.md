# ADR-013: Application vs. Human Subject Identity Separation

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5 — Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation

## Context

Early manual tests exposed severe ambiguity between **AyushLM** (the AI software platform) and **Ayush Raj** (the human subject and creator):

1. Second-person pronouns (`"Who are you?"`, `"Who created you?"`) were treated as personal queries about Ayush Raj, failing with *"I do not have that information about Ayush Raj yet"* because the personal markdown corpus describes Ayush Raj in third person rather than describing the AI assistant itself.
2. Small 0.6B models conditioned on first-person system instructions plus third-person knowledge intermittently slipped into first-person impersonation (`"I am Ayush Raj, and my key projects include..."`).
3. Creator-possessive questions (`"What is your creator's technical background?"`) contain both second-person framing (`your`) and human-attribute intent (`technical background`), risking false routing to static creator bio boilerplate.

## Decision

Enforce strict architectural separation between `APPLICATION_IDENTITY` (`apps/gateway/src/identity/config.ts`) and human subject retrieval (`ayush_raj`) across three layers:

1. **Identity Config Separation (`config.ts`):** Define immutable application metadata (`AyushLM V1.0`, `ayushlm-v1`, creator `Ayush Raj (ayushcmd)`, base model `Qwen3 0.6B`) with localized `en`, `hi`, and `hinglish` Route A templates explicitly affirming *"I am an AI assistant, not Ayush Raj himself."*
2. **Entity-Subject Disambiguation (`intent.ts`):** Distinguish `asksAboutCreatorPossessive` (`/\b(creator'?s|developer'?s|author'?s|owner'?s|founder'?s)\b/`) from assistant meta queries (`"Who created you?"`, `"AyushLM को किसने develop kiya hai?"`). Creator-possessive attribute questions resolve cleanly to `subject: 'ayush_raj'` so they retrieve real skills/education records.
3. **History Voice Isolation & Guardrails (`context.ts`, `prompt.ts`, `guardrails.ts`):** Exclude prior `subject === 'assistant'` pairs from `boundedHistory` before human RAG queries so 0.6B models do not mimic first-person AI voice during human biographies, explicitly instruct third-person narration (`"Ayush Raj"`, `"he"`, `"his"`), and sanitize any residual `"I am Ayush Raj"` / `"Main Ayush Raj hoon"` prefix leaks deterministically.

## Consequences

- **Positive:** Eliminates false abstentions on `"Who are you?"` and `"Who created you?"` across English, Hindi, Hinglish, and mixed script (`Suite D` assistant cases `100%`), while preventing assistant-as-Ayush impersonation across multi-turn transitions (`Suite C` `scen-01`, `scen-03`, `scen-04`).
- **Maintainability:** Any future version bump (e.g., `v1.1` or model swap) updates `APPLICATION_IDENTITY` in one module without touching `ayush_datasets/*.md`.
