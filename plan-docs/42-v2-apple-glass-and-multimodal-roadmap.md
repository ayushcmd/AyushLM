# 42 — V2.0 Future Roadmap: Liquid-Glass UI, Multimodal & Self-Hosted Re-Introduction

> **Date:** 2026-11-25  
> **Status:** Post-V1.0 Architectural Plan (Deferred Cleanly Out of V1.0 Scope)  

---

**2026-11-26 scope update.** The static glass theme moved forward to V1.5 under issue #13. The remaining V2.0 capabilities below retain their original scope.

## 1. Visual Evolution: Apple-Inspired Liquid-Glass Refresh

- Preserve V1.0 Graphite Glass accessibility & zero-clutter layout while introducing subtle translucent layered surfaces, dynamic depth blurs, and refined micro-transitions across desktop & mobile drawers.

## 2. Multimodal Extensibility (`ProviderRegistry`)

Built atop `ProviderCapability` flags defined in Phase 5B/6 without polluting V1.0 deployment:
- **Speech-to-Text (STT):** Groq `whisper-large-v3-turbo` voice input composer.
- **Text-to-Speech (TTS):** Groq `canopylabs/orpheus-v1-english` voice readback toggle.
- **Web Search & Vision:** Dedicated search/vision capabilities registered as discrete external adapters with independent quota counters.

## 3. Private Generative Inference Option

If dedicated GPU/self-hosted compute becomes available post-V1.0, `OllamaProvider` (or OpenAI-compatible vLLM/`llama.cpp` adapter) can be re-enabled by setting `OLLAMA_ENABLED=true` + `ollama_enabled=1`, automatically restoring generative synthesis over private knowledge records without altering frontend components or privacy guardrails.
