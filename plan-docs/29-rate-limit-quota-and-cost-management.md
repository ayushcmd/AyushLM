# 29 — Rate Limit, Free-Tier Quota & Cost Management

> **Phase:** Phase 5B — Multi-Model Intelligence & Groq Integration  
> **Primary Source Files:** [usage.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/usage.ts), [0003_multi_provider_intelligence.sql](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/migrations/0003_multi_provider_intelligence.sql), [rateLimit.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/middleware/rateLimit.ts)

---

## 1. Zero-Dollar Cost & Free-Tier Ceilings

Phase 5B maintains AyushLM V1.0's **$0.00 monthly runtime operating budget**:
- **Deterministic Bypass (`ROUTE_A` / `ROUTE_B` / `ROUTE_E`):** Observed **`64.2%`** bypass during live Studio telemetry (`0 / 204` fallbacks triggered under healthy operation), costing zero tokens on local CPU or remote Groq.
- **Groq Free-Tier Guardrails:** Enforces configurable minute and daily request/token ceilings (`rpm=30`, `rpd=1,000`, `tpm=8,000`, `tpd=200,000`) with a conservative **`10%` safety headroom** (`effectiveRpm=27`, `effectiveRpd=900`, `effectiveTpd=180,000`).

---

## 2. Atomic D1 Reservation & Reconciliation

`reserveProviderQuota()` prevents concurrent request bursts from overshooting provider budgets:
1. Initializes `minute` (`YYYY-MM-DDTHH:MM`) and `day` (`YYYY-MM-DD`) counter rows in `provider_usage_counters` via `INSERT OR IGNORE`.
2. Atomically increments request and estimated token totals using conditional `WHERE request_count < effectiveLimit AND total_tokens + estimated <= effectiveTokenLimit` updates.
3. Compensates (rolls back) partial reservations if one window succeeds while the other fails under race contention.
4. After execution, `reconcileProviderUsage()` adjusts total counters using exact upstream `prompt_tokens` and `completion_tokens` reported by Groq/Ollama and records rate-limit `429` or error metrics.

---

## 3. Privacy-Preserving Telemetry

`inference_telemetry_events` logs `provider_id`, `foundation_model`, `route`, `policy_route`, `routing_reason`, `fallback_occurred`, `deterministic_bypass`, `latency_ms`, `ttft_ms`, token counts, and `rate_limit_outcome` without storing raw prompts, responses, or PII.
