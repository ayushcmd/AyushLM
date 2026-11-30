# Chapter 22 — Multi-Model Routing & Capability-Based Provider Abstraction

> **Phase 5B Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [capabilities.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/capabilities.ts), [registry.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/registry.ts), [router.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/router.ts), [responsePolicy.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/responsePolicy.ts)

---

## 1. Learning Objectives

1. Understand why coupling an AI backend to one hardcoded model (`OllamaProvider`) hits fundamental capacity vs privacy vs latency trade-offs.
2. Design a **Capability-Typed Provider Registry** supporting `text_generation` today while leaving typed extension contracts (`speech_to_text`, `text_to_speech`, `vision`, `search`) cleanly decoupled.
3. Derive a formal **Multi-Constraint Routing Decision Function** balancing epistemic privacy constraints, response latency, complexity depth, and API budget.

---

## 2. Core Intuition & Real-World Analogy

Think of a modern emergency hospital triage desk:
- **Deterministic Desk (`Route A / B`):** Checking blood pressure or handing out a printed clinic pamphlet happens instantly at reception without pulling a brain surgeon out of surgery.
- **On-Site Confidential Specialist (`Local Qwen3 0.6B` / `Route C`):** Sensitive patient records stay inside the hospital's sealed vault (`self_hosted_local`)—never faxed to external clinics.
- **Cloud Super-Specialist (`Groq GPT-OSS 20B / 120B` / `Route F` / `Route D`):** Open-ended medical theory, coding puzzles, humor, or creative brainstorming (with zero private records) go to the external high-reasoning compute engine when available.

---

## 3. Formal Multi-Constraint Routing Model

Given query $q$, conversation progress state $S$, allowed visibility scope $V$, owner runtime configuration $C$, and active provider health $H$:

$$\text{Route}(q, S, V, C, H) = \arg\min_{p \in \mathcal{P}_{\text{eligible}}(q, V, C, H)} \Big( \alpha \cdot \text{Latency}(p) + \beta \cdot \text{Cost}(p) - \gamma \cdot \text{ReasoningGain}(p, q) \Big)$$

Subject to the **non-negotiable hard constraints** (lexicographic filter before optimization):
1. **Epistemic Certainty First:** If $q$ maps cleanly to verified deterministic D1 data (`ROUTE_A_DETERMINISTIC_FAST_PATH` or `ROUTE_B_VERIFIED_FACT`), no LLM $p$ is invoked ($\text{Cost}=0, \text{Hallucination}=0$).
2. **Privacy Boundary Gate (`privacyPolicy.ts`):** If data contains `private` rows OR owner personal history, $\mathcal{P}_{\text{eligible}} \subseteq \{\text{ollama}, \text{deterministic}\}$ (remote providers strictly pruned before ranking!).
3. **Health & Budget Eligibility (`registry.ts` & `usage.ts`):** Any provider with open circuit breaker or exhausted headroom quota is dropped from $\mathcal{P}_{\text{eligible}}$.

```mermaid
flowchart TD
    Req["Incoming Request"] --> Privacy["Privacy Classification\n(private vs opted-in public vs general)"]
    Privacy -->|"Private / Unapproved Personal"| LocalOnly["Eligible Pool = {ollama}\n(ROUTE_C_LOCAL_PERSONAL_RAG)"]
    Privacy -->|"General or Approved Public"| Pool["Eligible Pool = {groq, ollama}"]
    Pool --> Strategy{"Routing Strategy\n(auto | prefer_qwen | prefer_groq | local_only)"}
    Strategy -->|"auto / prefer_groq"| TryGroq["Primary: groq\nFallback: ollama"]
    Strategy -->|"prefer_qwen"| TryQwen["Primary: ollama\nFallback: groq"]
    Strategy -->|"local_only"| LockedLocal["Primary: ollama\nFallback: none"]
```

---

## 4. Walkthrough of AyushLM Implementation

1. **[capabilities.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/capabilities.ts):** Defines `ProviderCapability` and `ProviderMetadata` (`modelIds`, `privacyClassification`, `costPolicy.paidUsageEnabled = false`).
2. **[registry.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/registry.ts):** Registers instances via `registry.register(provider)` and resolves capabilities cleanly via `listByCapability('text_generation')` and `isProviderEligible(id, 'text_generation')`.
3. **[router.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/router.ts):** Preserves legacy `route` enum strings (`ROUTE_A_ASSISTANT_IDENTITY` .. `ROUTE_F_GENERAL_LLM`) alongside canonical Phase 5B `policyRoute` (`ROUTE_A_DETERMINISTIC_FAST_PATH` .. `ROUTE_F_GENERAL_CONVERSATION`).

---

## 5. Common Pitfalls Caught in Production (Case Study)

- **Schema Drift Between Backend Metadata and UI:** During live browser verification, `OllamaProvider.getMetadata()` emitted `modelIds` and `privacyClassification`, while `StudioSystem.tsx` initially rendered `.availableModels.join(', ')`, crashing `/studio/system` with `TypeError`. Defensive type alignment plus integration UI tests catching field names eliminated the discrepancy cleanly.

---

## 6. Interview Questions & Self-Check Exercises

1. **Q:** Why enforce hard privacy constraints *before* evaluating provider latency or quality utility?  
   **A:** Soft weights allow a fast remote model to "outscore" local inference on latency, potentially leaking confidential records. Hard lexicographic constraint pruning (`privacyDecision.allowed === false`) mathematically removes external candidates from the feasible set.
2. **Exercise:** Trace `selectMultiProviderExecutionTargets()` when `routingMode = 'prefer_groq'` on an owner query asking for CBSE school marks. Verify both `primaryTarget.providerId` and `fallbackTarget` resolve strictly to Ollama (`fallbackTarget === undefined`).

## 7. Phase 1 acceptance lab

Trace one explicit review through primary draft, eligible Gemini correction and final Groq synthesis. All three calls reserve quota and share the same three-attempt/55-second budget. Compare to the identical Groq-only question using correctness, relevance, completeness and clarity criteria defined before reading responses. Include latency, failed attempts and quota reservations in the comparison.

The recorded six-question experiment found equal scores with 7 versus 13 generation attempts and median full-response times of 1,279.5 versus 5,623 ms. It supports leaving optional collaboration off locally, not a broad conclusion that either architecture always wins. Two initially quota-blocked follow-ups are retained alongside the successful supplemental pair. See plan-docs/v2-phase1-acceptance-report.md.

Exercise — explain why a free model listed with a no-training host can still fail strict OpenRouter account routing, and why data_collection=deny alone does not promise zero retention. Never activate a new downstream host based solely on catalogue metadata.
