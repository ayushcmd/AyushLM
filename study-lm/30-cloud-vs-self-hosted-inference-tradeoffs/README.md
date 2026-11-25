# Chapter 30 — Cloud vs. Self-Hosted Inference Trade-Offs (Qwen3 vs. Groq V1.0)

> **Phase 6 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [inferenceConfig.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/config/inferenceConfig.ts), [router.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/router.ts), [ADR-023](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/decisions/023-groq-only-v1-production-architecture.md)

---

## 1. Architectural Comparison

| Dimension | Phase 1–5 Local Self-Hosted (`qwen3:0.6b` GGUF) | Planned Cloud Run (`llama.cpp` Container) | Phase 6 Production (`Groq GPT-OSS 20B / 120B`) |
| :--- | :--- | :--- | :--- |
| **Model Scale & Reasoning** | `751.63M` params (`Q4_K_M`, 2k ctx) | `0.6B–1.7B` CPU-bound | `20B` / `120B` frontier-grade (`131k` ctx) |
| **Cold Start / Wake Latency** | Local process (always warm locally) | `500 ms–15 s` container cold start | `< 5 ms` Worker isolate + Groq hosted pool |
| **Infrastructure Cost & Billing** | `$0` local hardware (`783 MB` RAM) | GCP billing account & payment verification required | **`$0/month`** (Cloudflare Free + Groq Free) |
| **Multilingual & Complex Synthesis** | Weak Devanagari/complex comparison unless bypassed | Limited by CPU RAM (`1–2 GB`) | Strong native fluency (`18/18` live Phase 5B eval) |
| **Private Data Guarantee** | Full generative synthesis locally | Full generative synthesis inside owner VPC | Private records **never leave D1**; deterministic summary + privacy notice |

## 2. Why Self-Hosted Deployment Was Discontinued for V1.0
While local `qwen3:0.6b` established rigorous engineering foundations (quantization math, KV caches, `think: false` tuning, deterministic bypass routing, and streaming guardrails), Google Cloud Run required upfront billing activation that conflicted with the owner's zero-payment production constraint. Retiring active Ollama/Qwen dependencies (`OLLAMA_ENABLED=false`) while keeping the historical data intact delivered immediate global accessibility without sacrificing security.

## 3. Handling Private Records Without a Self-Hosted Model
Security invariants dictate that `visibility = 'private'` records and owner-private conversations **never** touch external LLM endpoints:
$$\text{if } (\text{PrivateContext} \land \neg \text{OllamaEnabled}) \implies \text{Route B Deterministic D1 Summary} + \text{Privacy Boundary Notice}$$
Visitors remain completely blocked (`ROUTE_D_ABSTENTION` or public-only retrieval), while authenticated owners still read exact stored D1 facts accompanied by a transparent explanation that third-party generative synthesis is intentionally disabled for private data.

## 4. Extensibility for V2.0
Because `InferenceProvider` and `ProviderRegistry` decouple HTTP API contracts (`ayushlm-v1`) from underlying backends, future V2.0 releases can plug in Groq multimodal adapters (`whisper-large-v3-turbo`, `orpheus-v1-english`) or re-activate a dedicated private LLM endpoint simply by toggling configuration flags without refactoring frontend chat clients or database schemas.
