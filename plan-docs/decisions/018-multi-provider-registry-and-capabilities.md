# ADR-018: Multi-Provider Inference Registry & Extensible Capability Architecture

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5B — Intelligent Multi-Model Routing, Groq Integration & Natural Conversational Intelligence

## Context

AyushLM V1.0 previously hardcoded direct `OllamaProvider` instantiation inside HTTP route handlers (`apps/gateway/src/routes/chat.ts`), limiting runtime intelligence to a single `751.63M` parameter local model (`qwen3:0.6b` as `ayushlm-v1`) with no health circuit-breaking, no backup failover, and no clean extension path for future speech (`stt`, `tts`), vision, or web-search backends.

## Decision

Introduce a capability-aware **`ProviderRegistry`** (`apps/gateway/src/inference/registry.ts`) backed by explicit capability typing (`apps/gateway/src/inference/capabilities.ts`):

- **Typed Capabilities:** `ProviderCapability = 'text_generation' | 'speech_to_text' | 'text_to_speech' | 'realtime_voice' | 'image_understanding' | 'web_search'`.
- **Unified Provider Contract:** Every `InferenceProvider` exposes `name`, `capabilities`, `getMetadata()`, `isAvailable()`, `chat()`, and `chatStream()`, plus structured `ProviderError` categories (`auth_error`, `rate_limit`, `timeout`, `server_error`, `network_error`, `invalid_request`, `empty_response`, `aborted`).
- **Circuit-Breaker Cooldowns:** `ProviderRegistry` opens time-bounded cooldowns per provider (`5 min` on `auth_error`, `Retry-After` window on `rate_limit`, progressive `15s–60s` backoff on consecutive transient failures) without tearing down worker state.
- **Current Text Scope:** Only `text_generation` is implemented (`ollama` and `groq`). Non-text modalities exist strictly as typed capability contracts for future releases without adding speculative runtime code or dead UI controls.

## Consequences

- **Positive:** HTTP routes interact cleanly with registered capabilities instead of concrete HTTP clients, allowing safe parallel evolution of Ollama, Cloud Run `llama.cpp`, Groq, and future specialized providers.
- **Trade-off:** Circuit-breaker state in stateless Workers lives per isolate; persistent multi-region coordination remains delegated to D1 quota counters (`provider_usage_counters`).
