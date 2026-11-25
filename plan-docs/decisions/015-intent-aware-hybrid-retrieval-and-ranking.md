# ADR-015: Intent-Aware Hybrid Retrieval & Ranking Refinements

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5 — Hybrid Intelligence Engine, Conversational Optimization, Guardrails & Production Evaluation

## Context

Phase 2–4 keyword/IDF + SQL retrieval achieved strong baseline recall on clean English keyword prompts (`84%` Phase 2 evaluation), but exhibited six systematic precision and recall defects under realistic Phase 5 workloads:

1. **Single-Character Roman Numeral Dropping:** `tokenize()` filtered `token.length >= 2`, erasing `I` and `V` from `"Semester I"`, `"Semester V"`, and `"Elective I"`, misranking Semester IV/VIII above Semester I.
2. **Devanagari & Hinglish Gaps:** Queries containing `आयुष`, `राज`, `सुपरहीरो`, or mixed scripts lacked proper subject-anchor / stopword coverage and suffered from JavaScript RegExp `\b` failing around non-ASCII Devanagari characters.
3. **Aggressive Substring Collisions & Unknown Fact Leaks:** Unconstrained `text.includes(token)` matched `'bank'` against `'banking dashboard'`, `'account'` against `'accountability'`, and `'gaming'` against `'games'`; meanwhile generic fillers (`personal`, `own`, `home`, `group`, `number`) or negative stub bullets (`"Phone and other contact details: not established."`) caused unknown queries to pass into Route C instead of Route D abstention (causing real hallucinations like `"mother's maiden name is Raj"` and `"summer vacation in Delhi"`).
4. **Public School-Marks Leak:** Queries mentioning `10` / `12` / `CBSE` in `public` scope matched unrelated public records containing digits (`karma`, `2024`) instead of deterministically abstaining.
5. **Documented Entity Misses:** Standalone queries naming Ayush's documented projects (`Open Workers`, `FitoGlobe`, `Chess-Khelo`, `India Crime Analytics`) or IIT Patna course codes (`BO CDA 210`) without mentioning `"Ayush"` bypassed RAG into `ROUTE_F_GENERAL_LLM` (causing `"UTS Sydney"` hallucination on `BO CDA 210`).
6. **Meta-Rules Prompt Pollution:** Retrieval of `technical-source-and-llm-handling-rules` wasted scarce 0.6B tokens unless disclosure rules were explicitly requested.

## Decision

Upgrade `apps/gateway/src/retrieval/normalizer.ts`, `engine.ts`, `context.ts`, and `intent.ts` with intent-aware hybrid retrieval:

1. **Compound Roman Numeral Preservation (`normalizer.ts`):** Detect `semester (i..viii|1..8)` and `elective (i..v|1..5)` phrases and emit compound tokens (`semester i`, `semester v`, `elective i`) before length filtering.
2. **Morphological & Strict-Boundary Matching (`engine.ts`):** Enforce word-boundary matching across ASCII tokens—strict plural boundaries for multi-word tokens (`semester i`), short roots (`<= 4` chars), and collision-prone words (`bank`, `gaming`, `account`), plus controlled English inflection stems (`expect`->`expected`, `graduate`->`graduation`, `study`->`studied`) for longer tokens (`>= 5` chars).
3. **Unknown Abstention & Negative Contact Guards (`engine.ts`):**
   - Filter weak non-identifying modifier tokens (`WEAK_TOPICAL_TOKENS`) when counting strong matches.
   - Reject ungrounded relation/travel/device compounds (`mother`, `maiden`, `vacation`, `travel`, `blood`, `tennis`, `laptop`, `gaming`) when all marker tokens miss (`missingAllUngroundedMarkers`).
   - Ignore `"Phone and other contact details: not established."` when evaluating phone/mobile-only queries.
   - Deterministically return empty results on public-scope `explicitSchoolMarksRequested` queries.
4. **Targeted Result Budgets (`router.ts`):** Restrict `retrievalLimit` to `1` for skills tables, skill simplifications/summaries, explicit single-semester queries, and single-project comparison targets; keep `3` for broad/overview queries and `4` for portfolio overviews.
5. **Meta-Rule Suppression & Clean `<facts>` Delimiters (`engine.ts`, `retrieval/context.ts`):** Exclude `meta-rules` records unless explicitly queried, and wrap chunks in `<facts>` blocks rather than `"JSON array"` prose to prevent self-referential prompt leakage.

## Consequences

- **Positive:** Suite B retrieval reached `100.0%` hit rate and `0.9674` MRR across 60 diverse cases (`9/9` unknown-fact cases cleanly routed to `ROUTE_D_ABSTENTION` at `< 105ms`), while eliminating false hallucinations on `BO CDA 210`, `mother's maiden name`, `summer vacation`, and `bank account balance`.
- **Devanagari Lesson:** JavaScript `\b` word boundaries MUST never wrap Unicode Devanagari words in `RegExp`; substring checks (`.includes()`) or Unicode-aware lookarounds are mandatory for Hindi matching.
