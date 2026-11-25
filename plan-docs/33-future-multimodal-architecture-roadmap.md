# 33 — Future Multimodal & Specialized Capability Roadmap

> **Phase:** Phase 5B Planning Track (Deferred Capabilities — Interface Contracts Ready, Not Implemented)  
> **Primary Source File:** [capabilities.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/capabilities.ts)

---

## 1. Design Principle

Phase 5B focuses exclusively on **text conversation**. Future releases may expand AyushLM into voice, vision, and search modalities without rewriting routing, quota, privacy, or Studio UI layers because `ProviderCapability` and `ProviderRegistry` already abstract capability discovery.

---

## 2. Planned Future Capabilities (Post-Phase 6)

| Capability Contract | Candidate Open/Free-Tier Provider Options | Security / Cost Requirement |
| :--- | :--- | :--- |
| `speech_to_text` | Groq Whisper (`whisper-large-v3-turbo`), Browser Web Speech API | Audio never persisted server-side; explicit mic permission |
| `text_to_speech` | Browser Web Speech Synthesis / Cloudflare / lightweight TTS APIs | Client-side preference toggle; strict byte-budget caps |
| `realtime_voice` | WebRTC / WebSocket turn-based audio streaming | Rate-limited concurrent sessions; scale-to-zero friendly |
| `vision` / `image_generation` | Multimodal Vision models (only non-private uploads by default) | MIME/size validation; no private photo uploads externally without opt-in |
| `search` | Controlled web search providers | Explicit opt-in per query; strict grounded attribution separation |

---

## 3. Non-Negotiable Future Guardrails

Every future capability added to `ProviderRegistry` must inherit:
1. Per-capability circuit breakers and single-hop fallback behavior.
2. Atomic D1 quota enforcement (`provider_usage_counters`) with free-tier headroom limits.
3. Explicit privacy classification (`self_hosted_local` vs `external_restricted`) blocking private knowledge leakage.
