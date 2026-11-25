# 25 — Multi-Provider Architecture & Extensible Capabilities

> **Phase:** Phase 5B — Multi-Model Intelligence & Groq Integration  
> **Primary Source Files:** [capabilities.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/capabilities.ts), [provider.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/provider.ts), [registry.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/registry.ts), [inferenceConfig.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/config/inferenceConfig.ts)

---

## 1. Architectural Shift

Before Phase 5B, gateway route handlers instantiated `OllamaProvider` directly (`apps/gateway/src/routes/chat.ts`), coupling the HTTP control plane to a single local model. Phase 5B introduces an extensible **capability-aware provider registry** separating orchestration from backend adapters:

```mermaid
flowchart LR
    ChatRoutes["Gateway Routes\n(/v1/chat/completions, /v1/public/chat, /v1/owner/chat)"]
    Router["Hybrid Intelligence Router\n(router.ts + responsePolicy.ts)"]
    Registry["ProviderRegistry\n(capabilities + circuit breakers)"]
    Ollama["OllamaProvider\n(ayushlm-v1 / qwen3:0.6b)\n[self_hosted_local]"]
    Groq["GroqInferenceProvider\n(openai/gpt-oss-20b / 120b)\n[external_restricted]"]
    Future["Future Modalities\n(speech_to_text, text_to_speech, vision, search)\n[Interface Contracts Only]"]

    ChatRoutes --> Router
    Router --> Registry
    Registry --> Ollama
    Registry --> Groq
    Registry -.-> Future
```

---

## 2. Typed Capability Contract & Metadata

In [capabilities.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/capabilities.ts), `ProviderCapability` declares supported and reserved capabilities:
- **Implemented in Phase 5B:** `'text_generation'`
- **Typed Interface Contracts (deferred post-Phase 6):** `'embeddings' | 'speech_to_text' | 'text_to_speech' | 'vision' | 'image_generation' | 'search'`

Every provider implements `getMetadata(): ProviderMetadata` exposing `providerId`, `displayName`, `modelIds`, `defaultModel`, `capabilities`, `implementedCapabilities`, `executionMode` (`'local' | 'remote'`), `privacyClassification` (`'self_hosted_local' | 'external_restricted'`), `contextLimitTokens`, `maxOutputTokens`, `healthStatus`, `rateLimits`, and `costPolicy` (`paidUsageEnabled: false`).

---

## 3. Circuit-Breaker Management (`ProviderRegistry`)

`ProviderRegistry` ([registry.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/registry.ts)) maintains cooldown state per provider cleanly:
- **`auth_error` (`401`/`403`):** Opens cooldown immediately for **5 minutes (`300,000 ms`)**.
- **`rate_limit` (`429`):** Honors server `Retry-After` duration (`max(retryAfter * 1000, 10,000) ms` default).
- **Transient Errors (`timeout`, `server_error`, `network_error`):** Trips after $\ge 2$ consecutive failures using capped backoff `min(60,000, 15,000 * failures)`.
- **Reset:** Successful calls invoke `markSuccess(providerId)` immediately.
