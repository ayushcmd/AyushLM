# 42 — V2.0 Future Roadmap: Liquid-Glass UI, Multimodal & Self-Hosted Re-Introduction

> **Date:** 2026-11-25  
> **Status:** Post-V1.0 Architectural Plan (Deferred Cleanly Out of V1.0 Scope)  

---

**2026-11-26 scope update.** The static glass theme moved forward to V1.5 under issue #13. The capabilities below describe the historical exploratory roadmap; the approved lifecycle below supersedes it.

## Approved V2 lifecycle — 2026-11-30

1. **Phase 1 Unified Intelligence Engine — complete within owner-approved scope.** Groq primary, verified Gemini 3.1 Flash-Lite for eligible general conversation/fallback, prefer_groq routing and collaboration disabled by default. Retain the disabled OpenRouter adapter with activation deferred outside acceptance. Preserve existing privacy, quota, SSE and API protections. PR #21 proceeds to owner merge review after final verification.
2. **Phase 2 Live Voice — not started.** Requires its own specification and owner authorization. No voice changes are included in Phase 1.
3. **Phase 3 combined verification, deployment and release — not started.** Requires combined acceptance and explicit owner authorization before production actions.

The prepared Issue #10 text is in [v2-issue-10-update.md](v2-issue-10-update.md). Historical visual, search/vision and self-hosting ideas below do not authorize additional Phase 1 or Phase 2 work.

## 1. Visual Evolution: Apple-Inspired Liquid-Glass Refresh

- Preserve V1.0 Graphite Glass accessibility & zero-clutter layout while introducing subtle translucent layered surfaces, dynamic depth blurs, and refined micro-transitions across desktop & mobile drawers.

## 2. Multimodal Extensibility (`ProviderRegistry`)

Built atop `ProviderCapability` flags defined in Phase 5B/6 without polluting V1.0 deployment:
- **Speech-to-Text (STT):** Groq `whisper-large-v3-turbo` voice input composer.
- **Text-to-Speech (TTS):** Groq `canopylabs/orpheus-v1-english` voice readback toggle.
- **Web Search & Vision:** Dedicated search/vision capabilities registered as discrete external adapters with independent quota counters.

## 3. Private Generative Inference Option

If dedicated GPU/self-hosted compute becomes available post-V1.0, `OllamaProvider` (or OpenAI-compatible vLLM/`llama.cpp` adapter) can be re-enabled by setting `OLLAMA_ENABLED=true` + `ollama_enabled=1`, automatically restoring generative synthesis over private knowledge records without altering frontend components or privacy guardrails.
