# ADR-021: Bounded Provider Fallback, Midstream Stream Safety & Free-Tier D1 Quotas

- **Status:** Accepted
- **Date:** 2026-11-25
- **Phase:** Phase 5B — Intelligent Multi-Model Routing, Groq Integration & Natural Conversational Intelligence

## Context

Free-tier external APIs enforce strict per-minute (RPM/TPM) and daily (RPD/TPD) limits (`30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD` baseline), and streaming connections can fail either before headers arrive or mid-response after visible tokens reach the user.

## Decision

Implement **`fallback.ts`** (`executeWithFallback`, `streamWithFallback`) and **`usage.ts`** (`reserveProviderQuota`, `reconcileProviderUsage`, `recordInferenceTelemetry`) persisted via Migration `0003_multi_provider_intelligence.sql`:

1. **Atomic Safety-Headroom Reservation:** Reserves estimated request/token budgets across minute and day D1 windows using `UPDATE ... WHERE request_count < effectiveLimit` with a conservative `10%` safety margin and compensating rollback if one window wins a race while the other hits cap.
2. **Bounded Single-Hop Failover:** Attempts at most two eligible providers per request (`primary -> fallback`) within an aggregate deadline (`55s` non-streaming / `60s` streaming), re-evaluating `evaluateProviderPrivacyPolicy()` on the fallback candidate.
3. **Un-Corrupted Midstream Invariant:** In `streamWithFallback()`, fallback occurs **strictly before the first visible token is emitted**. Once partial tokens reach the SSE stream, subsequent errors emit `{ type: 'interrupted', errorMessage }` (`{ error: { type: 'interrupted_stream', retryable: true } }`), surfaced in `apps/web` with an explicit **Retry** button rather than concatenating a second provider's answer mid-sentence.

## Consequences

- **Positive:** Prevents concurrency quota overshoot, protects multi-tenant availability if Groq rate-limits or drops, and preserves clean readable UI threads during mid-stream faults.
