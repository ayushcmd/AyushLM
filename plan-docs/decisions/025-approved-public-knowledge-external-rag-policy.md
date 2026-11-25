# ADR-025: Approved Public Knowledge External RAG Policy & Strict Private Data Isolation

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure

## Context

In a Groq-only deployment (`OLLAMA_ENABLED=false`), answering open-ended portfolio architecture comparisons (Route D) requires passing relevant knowledge chunks as context to Groq. However, AyushLM serves two strictly segregated visibility tiers (`public` vs `private`), and external third-party APIs must never receive private records, owner-private chat history, or credentials.

## Decision

1. **Enable Approved Public Excerpts on Groq:** With explicit owner authorization documented for Phase 6, enable `GROQ_ALLOW_PUBLIC_KNOWLEDGE=true` and `allow_public_knowledge_external=1` (via migration `0004`), permitting retrieval of **relevant excerpts** (not bulk full-database dumps) strictly from the 4 approved public Markdown sources (`identity.md`, `education.md`, `technical-profile.md`, `lifestyle.md`, totaling 99 public records).
2. **Enforce Fail-Closed Private Boundary (`allowPrivateDataExternal = false`):** Lock `allowPrivateDataExternal` to `false` in code (`inferenceConfig.ts`) and reject HTTP attempts to enable it with HTTP `403` (`privacy_boundary_locked`). Remove false owner-mode tainting from `conversationState.ts` and `router.ts` so the authenticated Owner can freely ask general or **public** RAG questions via Groq, while any turn hitting `visibility = 'private'` records or private keywords (`school marks`, `CBSE`, `DOB`, credentials) is strictly blocked from Groq.
3. **Deterministic Private Summary Without Local Runtime:** When a private query requires synthesis and `ollamaEnabled === false`, `planHybridResponse()` intercepts before Groq dispatch and returns a deterministic structured summary directly from Cloudflare D1 along with source citations and an explicit **Privacy Boundary Notice** explaining why generative synthesis of private records is disabled in cloud-only mode.
4. **Honest External Data-Retention Posture:** Never claim Zero Data Retention (ZDR) is active unless explicitly configured in Groq Console Data Controls (`external_data_retention_note`).

## Consequences

- **Positive:** Verified by synthetic private canary testing in live production: unauthenticated users never see private records, and authenticated owner queries hitting private records stay `provider: 'deterministic'` with zero Groq API traffic.
