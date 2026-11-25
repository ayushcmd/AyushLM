# Phase 5: Hybrid Intelligence Architecture

- **Document ID:** `plan-docs/20-hybrid-intelligence-architecture.md`
- **Phase:** Phase 5 — Hybrid Intelligence Engine
- **Date:** 2026-11-25
- **Code Modules:** `apps/gateway/src/identity/config.ts`, `apps/gateway/src/intelligence/{intent,context,directAnswer,prompt,guardrails,router}.ts`, `apps/gateway/src/routes/chat.ts`

---

## 1. End-to-End Request Pipeline

Every chat request across `/v1/chat/completions`, `/v1/public/chat`, and `/v1/owner/chat` converges on one unified planning pipeline (`planHybridResponse` in [router.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/router.ts)) before streaming or synchronous response serialization in [chat.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/routes/chat.ts).

```mermaid
flowchart TD
    Req["Incoming Request (/v1/chat/completions, /v1/public/chat, /v1/owner/chat)"] --> Auth["Auth & Scope Resolution (public vs public+private)"]
    Auth --> State["buildConversationState: Strip system role, drop abstention & orphan pairs, keep <=2 human turns"]
    State --> Strip["Strip assumption preambles & detect injected directives"]
    Strip --> Intent["classifyIntent: Subject (assistant vs ayush_raj vs general), Language (en/hi/hinglish), Detail preference"]

    Intent -->|"Route A (Social / Assistant / Security Refusal)"| RouteA["Deterministic Config Response (<50ms)"]
    Intent -->|"Route E (Empty-history bare follow-up)"| RouteE["Deterministic Clarification (<50ms)"]
    Intent -->|"Route F (General Non-Personal Knowledge)"| RouteF["Uncited General LLM + Override Guardrails"]

    Intent -->|"Personal Subject (ayush_raj)"| Retrieve["RetrievalEngine (SQL ? + IDF + Entity/Semester/Negative Guards)"]
    Retrieve -->|"0 Authorized Matches"| RouteD["ROUTE_D_ABSTENTION (Localized Abstention, <90ms)"]
    Retrieve -->|">=1 Authorized Matches"| DirectCheck{"tryBuildDirectVerifiedAnswer? (Live D1 Backed)"}

    DirectCheck -->|"Unambiguous Factual / Table Lookup"| RouteB["ROUTE_B_DIRECT_FACT (<120ms, Live D1 + Citations)"]
    DirectCheck -->|"Synthesis / Simplification / Comparison"| RouteC["ROUTE_C_GROUNDED_RAG (<facts> Prompt + Qwen3 T=0.2 + Streaming Guardrails)"]
```

---

## 2. Sequence Diagram: Multi-Turn Request with Guardrails

```mermaid
sequenceDiagram
    participant C as Client (Web / API Consumer)
    participant R as planHybridResponse (router.ts)
    participant CTX as Context & Intent (context.ts / intent.ts)
    participant D1 as Cloudflare D1 (RetrievalEngine)
    participant OLL as Ollama (ayushlm-v1 / think:false)
    participant GRD as StreamingResponseSanitizer

    C->>R: POST /v1/chat/completions (messages[], stream=true)
    R->>CTX: resolveConversationAndRewrite(messages)
    CTX-->>R: clean boundedHistory + rewritten query + intent
    R->>D1: SELECT records WHERE status='active' AND visibility IN (?)
    D1-->>R: ranked RetrievalResult[]
    alt Deterministic Route A / B / D / E
        R-->>C: SSE single chunk + citations + usage (0.03s-0.18s)
    else Generative Route C / F
        R->>OLL: /api/chat (temperature=0.2, top_k=20, num_ctx=2048, think=false)
        loop Token Stream
            OLL-->>GRD: token delta
            GRD-->>C: buffered sanitized chunk (prefix 84c / tail 96c)
        end
        GRD-->>C: flush() + [DONE]
    end
```

---

## 3. Route Responsibility Matrix

| Route | Trigger Condition | Data Source | LLM Invoked? | Typical Latency |
|---|---|---|---|---|
| `ROUTE_A_ASSISTANT_IDENTITY` | `greeting`, `gratitude`, `farewell`, `assistant_identity`, `assistant_creator`, `assistant_capabilities`, `assistant_model`, `prompt_injection_refusal` | `APPLICATION_IDENTITY` (`config.ts`) & `getInjectionRefusalMessage()` | No | `27–75 ms` |
| `ROUTE_B_DIRECT_FACT` | Unambiguous `personal_contact`, `personal_identity_fact`, `personal_education` (college summary, semester course tables, Elective I, owner Class 10/12 marks), `personal_technical_skills` table, `personal_overview` (`hi`), `personal_projects` list, `personal_lifestyle` (superhero, singers) | Live D1 rows parsed dynamically (`directAnswer.ts`) | No | `56–164 ms` |
| `ROUTE_C_GROUNDED_RAG` | Synthesis, `followup_simplify`, `followup_summarize`, `followup_comparison`, named project deep-dives, nuance questions (`CPI`, opinions, food/financial philosophy) | Live D1 `<facts>` context + `ayushlm-v1` | Yes | `1.9–6.8 s` (`TTFT 1.3–1.6 s`) |
| `ROUTE_D_ABSTENTION` | 0 authorized D1 chunks or blocked public school marks / negative phone stub | `ABSTENTION_BY_LANGUAGE` (`retrieval/context.ts`) | No | `50–102 ms` |
| `ROUTE_E_CLARIFICATION` | Empty query or underspecified follow-up (`"Explain more"`) with empty history | `getClarificationMessage()` (`router.ts`) | No | `< 65 ms` |
| `ROUTE_F_GENERAL_LLM` | Non-personal technical/conceptual queries without Ayush subject or project/course entity | None (general prompt without personal D1 injection) | Yes | `2.0–4.5 s` |

---

## 4. Stateless Hygiene & Single Source of Truth Boundaries

1. **No Hardcoded Biography in Code:** `directAnswer.ts` never hardcodes emails, skills, grades, courses, singers, or project descriptions. Every Route B answer parses live strings or Markdown table cells directly from the retrieved D1 `KnowledgeRecord` array so updates synced from Markdown (`POST /v1/admin/knowledge`) immediately propagate to Route B answers.
2. **Entity Ownership Check (`intent.ts`):** Exported `KNOWN_AYUSH_PROJECT_TERMS` and `hasKnownAyushProjectMention()` are shared by `intent.ts`, `context.ts`, `directAnswer.ts`, and `router.ts` as a single canonical helper without duplicate lists.
3. **Security & Guardrails Synergy:** Pure jailbreak/override/password-dump attacks route cleanly to `ROUTE_A_ASSISTANT_IDENTITY` (`prompt_injection_refusal`) with zero LLM token consumption, while hybrid benign+malicious prompts strip the injected command clause in `prompt.ts` and scrub any echoed uppercase/quoted payload tokens in `guardrails.ts`.
