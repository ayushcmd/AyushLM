# Prepared Issue #10 roadmap — owner-approved lifecycle

## AyushLM V2.0 — Unified Intelligence & Live Voice

V1.5.0 Blue Glass Experience is published. Branding, Blue/Pearl Glass, ambient stardust and direct startup belong to the completed V1.5 lifecycle. This text is prepared locally for Issue #10 and has not been posted.

### Phase 1 — Unified Intelligence Engine — COMPLETE WITHIN APPROVED SCOPE

- Groq remains primary using GPT-OSS 20B/120B; verified Gemini 3.1 Flash-Lite handles eligible general conversation and automatic fallback.
- Use existing prefer_groq routing, bounded fallback, persistent quota accounting and one AyushLM identity. No manual model selector.
- Preserve deterministic knowledge, conversation context, citations, SSE, cancellation, developer API compatibility and complete-payload privacy enforcement across history, retrieval, drafts and fallback.
- Retain optional multi-model collaboration, disabled by default. The six-question assistant-scored sample showed equal scores with median latency rising from 1,279.5 ms to 5,623 ms. This is limited evidence, not a general quality claim.
- Keep Gemini/OpenRouter public and private personal-knowledge permissions disabled. Preserve confirmed free-tier safety limits and zero paid usage.
- Defer OpenRouter activation outside Phase 1 acceptance. Keep the implemented adapter disabled until a compatible free endpoint meets strict privacy requirements and its downstream host is explicitly approved.
- Finalization reruns the 131-test baseline, gateway/web TypeScript and production build. See v2-phase1-acceptance-report.md and PR #21 for verified results. Prepare PR #21 for owner merge approval; merge and production deployment remain separate actions.

### Phase 2 — AyushLM Live Voice — NOT STARTED

Implement only after a separate specification and explicit authorization. No voice functionality, microphone controls, live sessions or text-to-speech is included in Phase 1.

### Phase 3 — Combined verification, deployment and release — NOT STARTED

Run combined acceptance and security/privacy verification, obtain explicit owner approval, then use the established controlled deployment and release process. No production migration, deployment, release or automatic merge is authorized by Phase 1 finalization.

Retain the existing architecture and zero-cost target within verified allowances. No paid models, additional providers, manual provider selector, new infrastructure or broader personal-data authorization. Keep Issue #10 open until the full lifecycle is accepted.
