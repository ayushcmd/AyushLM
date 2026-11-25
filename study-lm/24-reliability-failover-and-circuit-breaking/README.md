# Chapter 24 — Reliability Engineering, Failover & Circuit Breakers

> **Phase 5B Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [fallback.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/fallback.ts), [registry.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/registry.ts), [client.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web/src/api/client.ts)

---

## 1. Learning Objectives

1. Distinguish **Retry Storms** from **Bounded Single-Hop Failover** under strict HTTP/SSE latency budgets.
2. Implement the **Circuit Breaker Pattern** (`CLOSED`, `OPEN` cooldown Windows) for external AI endpoints (`401`, `429`, `5xx`, timeouts).
3. Guarantee the **Uncorrupted Streaming Invariant**: why you must never splice Provider B's continuation onto Provider A's aborted half-sentence.

---

## 2. Circuit Breakers vs. Blind Retries

When an external API begins returning `401 Unauthorized` or `429 Too Many Requests`, naive per-request retries amplify outages (**thundering herd / retry storm**) and burn connection slots inside Cloudflare Workers (`50ms–30s` isolate budgets).

`ProviderRegistry` prevents retry cascades with deterministic cooldown durations:
- **`auth_error` (`401`/`403`):** Immediately opens circuit for **$300,000\text{ ms}$ ($5\text{ min}$)**.
- **`rate_limit` (`429`):** Honors server `Retry-After` header ($\max(\text{RetryAfter} \times 1000, 10000)\text{ ms}$).
- **Transient Errors (`timeout`, `server_error`, `network_error`):** Trips after $\ge 2$ consecutive failures using capped linear backoff $\min(60000, 15000 \cdot k)\text{ ms}$.

```mermaid
stateDiagram-v2
    [*] --> Closed: Provider Healthy
    Closed --> Open: 1x auth_error (5m) OR 1x 429 (Retry-After) OR 2x transient (15-60s)
    Open --> Closed: Cooldown window expires & request succeeds
    Open --> Open: Requests skip cleanly before hitting upstream
```

---

## 3. Bounded Request Deadlines & Midstream SSE Safety

For any aggregate request deadline $D_{\max}$ (e.g., $60\text{s}$ streaming, $55\text{s}$ JSON):

$$T_{\text{remaining}} = D_{\text{start}} + D_{\max} - T_{\text{now}}$$

`streamWithFallback()` clamps every upstream `AbortController` timeout to $\min(T_{\text{provider}}, T_{\text{remaining}})$ and aborts failover if $T_{\text{remaining}} < 1,000\text{ ms}$.

### Why Midstream Failover Corrupts Text
Suppose Primary generates `"The time complexity of binary search is O("` and drops due to a network reset. Calling Backup with the original prompt would start over (`"Binary search divides a sorted array..."`), yielding garbled prose:
> `"The time complexity of binary search is O(Binary search divides a sorted array..."`

Therefore, `streamWithFallback()` tracks boolean `firstVisibleEmitted`:
- **Pre-First-Token (`firstVisibleEmitted === false`):** Silent seamless single-hop failover to backup provider!
- **Post-First-Token (`firstVisibleEmitted === true`):** Emits `{ type: 'interrupted', errorMessage }` (`{ error: { type: 'interrupted_stream', retryable: true } }`), which `AyushLMApiClient.streamChat()` catches via `onError` and surfaces a crisp **Retry** action button in [MessageItem.tsx](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web/src/components/chat/MessageItem.tsx).

---

## 4. Hands-On Verification & Exercises

1. Inspect `multi_provider.test.ts` lines testing `midFailOllama`: observe why `events.join('')` stops cleanly at `"Partial first token "` and `gotInterrupted === true`.
2. **Exercise:** Why must `canUseCandidate()` inside `fallback.ts` re-run `evaluateProviderPrivacyPolicy()` before dispatching to `fallback` even though `primary` was eligible? *(Hint: think of `prefer_qwen` fallback behavior when privacy classifies content differently per target provider.)*
