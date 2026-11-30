# Proposed Issue #10 update

## AyushLM V2.0 — Unified Intelligence & Live Voice

V1.5.0 Blue Glass Experience is published. Branding, Blue/Pearl Glass, ambient stardust and direct startup belong to the completed V1.5 lifecycle.

### Phase 1 — Unified Intelligence Engine

- Extend Groq with eligible Gemini and OpenRouter text adapters.
- Use bounded adaptive review, synthesis and fallback behind one AyushLM identity.
- Preserve deterministic knowledge, citations, streaming, cancellation and API compatibility.
- Apply privacy checks to complete history, retrieval, drafts and fallback. New-provider knowledge sharing remains disabled.
- Validate account access, free allowances, approved downstream hosts and persistent quota accounting.
- Record quality/latency evaluations, regression evidence and minimal Studio diagnostics.
- Current status is implementation with partial provider acceptance in draft PR #21. Owner-confirmed Gemini 3.1 Flash-Lite completion, SSE, collaboration and fallback passed locally; strict-policy OpenRouter access remains unresolved and disabled. All 131 tests, both TypeScript checks and production build passed. A six-question comparison showed no quality gain from collaboration, which remains optional and off locally. Gemini general-only fallback is active in local prefer_groq routing. See v2-phase1-acceptance-report.md.

### Phase 2 — AyushLM Live Voice

Develop voice only under its separate specification and authorization. It is excluded from Phase 1.

### Phase 3 — Combined verification, deployment and release

Run combined acceptance and security/privacy checks, obtain owner approval, then use the existing controlled deployment and release process.

Retain the current architecture and zero-cost target within verified free allowances. No paid inference, manual provider selector, new infrastructure, public registration, vision, search or unapproved personal-data sharing. Related implementation PRs must not close this issue before final acceptance.
