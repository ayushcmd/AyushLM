# Chapter 28 — Cost- & Quota-Aware AI Systems (Atomic Free-Tier Accounting)

> **Phase 5B Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [usage.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/usage.ts), [0003_multi_provider_intelligence.sql](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/migrations/0003_multi_provider_intelligence.sql)

---

## 1. Learning Objectives

1. Enforce **$0.00 Free-Tier Ceiling Guarantees** without central Redis/Upstash infrastructure using atomic Cloudflare D1 SQLite updates.
2. Solve **Concurrency Race Overshoots** using reservation + headroom margins + post-call token reconciliation.
3. Combine **Neuro-Symbolic LLM Bypass** with usage accounting to stretch free daily quotas across 2.5x–3x real user volume.

---

## 2. Two-Phase Reservation & Reconciliation Math

Check-then-act (`SELECT count ...; if count < limit -> fetch -> UPDATE count`) fails under concurrent requests because $k$ workers all read `count = limit - 1` simultaneously and overshoot by $k - 1$.

`reserveProviderQuota()` prevents overshoots atomically in two stages:

### Stage 1 — Safety Headroom & Conditional Reservation
Given vendor limit $L$ (`RPM`, `RPD`, `TPM`, `TPD`) and safety margin $m = 10\%$:

$$L_{\text{eff}} = \left\lfloor L \cdot (1 - \tfrac{m}{100}) \right\rfloor$$

Using estimated tokens $\hat{T} = \hat{T}_{\text{in}} + \hat{T}_{\text{max\_out}}$:

```sql
UPDATE provider_usage_counters
SET request_count = request_count + 1,
    total_tokens  = total_tokens + ?1
WHERE id = ?2
  AND request_count < ?3
  AND total_tokens + ?1 <= ?4
RETURNING id;
```

If **minute** reservation succeeds while **day** reservation returns empty (`updDay.length === 0`), `usage.ts` executes an immediate compensating rollback on the minute row so neither window leaks phantom usage!

### Stage 2 — Post-Completion Token Reconciliation
Once streaming or JSON inference finishes and upstream usage $T_{\text{actual}} = T_{\text{in}} + T_{\text{out}}$ arrives, `reconcileProviderUsage()` applies the signed token delta:

$$\Delta T = T_{\text{actual}} - (\hat{T}_{\text{in}} + \hat{T}_{\text{max\_out}})$$

keeping cumulative D1 daily token accounting accurate to exact provider billing counters while gracefully handling crashed/aborted turns (`actual = 0`, releasing unused output reservation).

---

## 3. Economic Amplification via Deterministic Bypass

If average daily user load sends $N$ requests and bypass fraction $b \in [0, 1]$ (observed **`64.2%`** in live Studio telemetry) resolves cleanly on D1/rule extractors (`ROUTE_A` / `ROUTE_B` / `ROUTE_E`):

$$N_{\text{supported}} = \frac{L_{\text{eff}}}{1 - b} \implies \text{at } b = 0.64, \; 900 \text{ RPD}_{\text{eff}} \approx 2,500 \text{ total daily conversations!}$$

---

## 4. Exercises

1. Inspect `apps/gateway/tests/multi_provider.test.ts`: review the 12-way `Promise.all` reservation test at `rpm: 5` and verify why `allowedCount === 4` and `blockedCount === 8`.
2. **Design Question:** Why does `inference_telemetry_events` store `provider_id`, `policy_route`, `latency_ms`, and token counts *without* storing user prompt text? Connect this to [ADR-005](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/decisions/005-local-conversation-storage-architecture.md).
