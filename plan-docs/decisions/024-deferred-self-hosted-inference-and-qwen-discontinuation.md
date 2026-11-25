# ADR-024: Discontinuation of Active Qwen3 / Self-Hosted Cloud Run Inference for V1.0

- **Status:** Accepted
- **Date:** 2026-11-25
- **Supersedes (Production Deployment):** [ADR-016](./016-qwen3-0.6b-retention-vs-upgrade-decision.md)
- **Phase:** Phase 6 — Groq-Only Intelligence, Cloudflare Production Deployment & Free-Tier Infrastructure

## Context

Early architecture phases envisioned containerizing `ayushlm-v1` (`qwen3:0.6b` GGUF via `llama.cpp`) into Google Cloud Run with `min_instances = 0` scale-to-zero. While this worked well locally on Ollama during Phases 1–5 (with `180 ms`–`1.62 s` local TTFT and `31.89`–`36.12 tok/s` throughput), GCP account activation required upfront payment verification, and local `0.6B` capacity exhibited multilingual and table-alignment fragility compared to frontier hosted models.

## Decision

1. **Discontinue Active Qwen3 & Self-Hosted Container Deployment for V1.0:** Do not build `llama.cpp` Cloud Run Docker images, push Artifact Registry artifacts, or provision GCP billing infrastructure.
2. **Prevent Dead `localhost:11434` Runtime Registrations:** Enforce `OLLAMA_ENABLED=false` in `apps/gateway/wrangler.toml` `[env.production.vars]` and `ollama_enabled=0` in D1 migration `0004_groq_only_production_policy.sql`. When `ollamaEnabled` is `false`, `OllamaProvider` is neither registered in `ProviderRegistry` nor targeted by `router.ts`.
3. **Preserve Historical Artifacts & Extensible Interfaces:** Retain all Phase 1–5 historical evaluation artifacts (`eval_grounded.json`, `eval_personalized.json`, `phase5_eval_report.json`), `labs/` scripts, and `study-lm/` quantization/inference chapters untouched. Retain the `InferenceProvider` TypeScript interface so a future V2.0 self-hosted or multimodal provider can plug in cleanly without rewriting chat routes.

## Consequences

- **Positive:** Achieves immediate public internet launch at `$0/month` on Cloudflare with simpler deployment topology (`wrangler deploy` + `wrangler pages deploy`).
- **Privacy Impact:** Without a live self-hosted local model, private knowledge records cannot undergo third-party generative synthesis in production; see [ADR-025](./025-approved-public-knowledge-external-rag-policy.md).
