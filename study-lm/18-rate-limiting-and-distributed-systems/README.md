# 18 — Rate Limiting, Edge Storage Tiers & Distributed Systems

> **Focus:** Distributed consistency models, CAP theorem at the edge, rate limiting algorithms, Cloudflare D1 vs KV vs Durable Objects, and HTTP 429 backpressure semantics.

---

## 1. Distributed Systems & Consistency at the Edge

Modern edge networks (e.g. Cloudflare Workers) run across 300+ data centers worldwide. Understanding how distributed state behaves across these physical locations is fundamental to building reliable systems.

### 1.1 The CAP & PACELC Theorems
- **CAP Theorem:** In the presence of a network **Partition (P)**, a distributed system must choose between **Consistency (C)** (every read receives the most recent write) or **Availability (A)** (every request receives a non-error response, without guaranteeing it contains the most recent write).
- **PACELC Theorem:** Extends CAP: If there is a **P**artition, how does your system choose between **A**vailability and **C**onsistency; **E**lse, when running normally without partitions, how does your system choose between **L**atency and **C**onsistency?

```mermaid
flowchart LR
    EdgeUser["User in Tokyo"]
    Edge1["Tokyo Edge Node (Isolate)"]
    Storage["Central Primary / Raft Consensus"]
    Edge2["Frankfurt Edge Node (Isolate)"]

    EdgeUser --> Edge1
    Edge1 -.->|Sync Write / Transaction| Storage
    Storage -.->|Replication| Edge2
```

---

## 2. Edge Storage Tiers Compared

Choosing a storage layer for rate limiting and state management requires balancing consistency, latency, and operational cost:

| Dimension | In-Memory (Worker Global) | Cloudflare KV | Cloudflare D1 (SQLite) | Cloudflare Durable Objects |
| :--- | :--- | :--- | :--- | :--- |
| **Consistency** | None (Isolate local) | Eventual (up to 60s delay) | **Strong / Serialized ACID** | Strong (Single Actor instance) |
| **Write Atomicity** | Local thread only | No (Overwrites latest) | **Yes (`BEGIN IMMEDIATE`)** | Yes (Single-threaded event loop) |
| **Read Latency** | $< 0.01\text{ ms}$ | $< 15\text{ ms}$ (Edge cached) | $5 - 25\text{ ms}$ (Query execution) | $50 - 150\text{ ms}$ (Routed to actor) |
| **Persistence** | Volatile (Wiped on recycle)| Persistent | **Persistent (Disk SQLite)** | Persistent (Key-Value storage) |
| **Cost** | Free | Free tier included | **Free tier included** | Paid Workers plan required |
| **AyushLM Selection** | Ephemeral caches only | Not suitable for counters | **Primary Rate Limiter & DB** | Not needed for current scale |

### 2.1 The KV Counter Race Condition
In an eventually consistent Key-Value store:
1. Edge Node A reads `requests = 59`.
2. Edge Node B simultaneously reads `requests = 59`.
3. Edge Node A increments and writes `requests = 60`.
4. Edge Node B increments and writes `requests = 60`.
5. **Result:** An attacker sends 120 requests across distributed regions, but the KV store registers only 60, allowing the rate limit to be easily bypassed.

### 2.2 Why D1 SQLite Solves the Problem
Cloudflare D1 routes all database write queries through a primary transactional coordinator. An atomic transaction ensures that every event is serialized and counted accurately.

---

## 3. Rate Limiting Algorithms in Depth

### 3.1 Fixed Window Counter
Counts requests within discrete clock intervals (e.g. 12:00:00 to 12:00:59):
- **Fatal Flaw (Boundary Spike):** If limit is 60 req/min, an attacker sends 60 requests at 12:00:59 and 60 requests at 12:01:00. Over a 2-second span, 120 requests penetrate the system (2x allowance), overwhelming downstream backends.

### 3.2 Sliding Window Log (AyushLM Architecture)
Instead of aggregating counts into coarse buckets, the sliding window log records the exact timestamp of every incoming request:

```mermaid
flowchart TD
    Now["Current Time: T_now"]
    Cutoff["Window Cutoff: T_now - 60s"]
    Events["Query: SELECT COUNT(*) FROM rate_limit_events WHERE identifier = ? AND timestamp >= Cutoff"]

    Now --> Cutoff --> Events
    Events --> Check{"Count >= Limit?"}
    Check -- Yes --> Reject["HTTP 429 Too Many Requests"]
    Check -- No --> Allow["Record INSERT and Proceed (HTTP 200)"]
```

#### Mathematical Invariant
At any instantaneous point in time $t$, the number of permitted requests in the continuous interval $[t - \Delta t, t]$ is strictly bounded by:

$$N_{\text{events}}(t - \Delta t, t) \le L_{\text{max}}$$

There are zero window-boundary loopholes.

---

## 4. HTTP 429 Protocol Semantics & Standards

When rate limiting triggers, returning a generic error causes confused clients and aggressive retry storms. Standards-compliant APIs implement RFC 6585:

### 4.1 Response Headers
```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
Retry-After: 42
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1732456042
```
- `Retry-After`: Number of seconds the client **must** wait before attempting another request.
- `X-RateLimit-Limit`: Maximum permitted requests in the current window.
- `X-RateLimit-Remaining`: Remaining request quota in the active window.
- `X-RateLimit-Reset`: Unix timestamp when quota fully resets.

### 4.2 Standardized JSON Body
```json
{
  "error": {
    "message": "Rate limit exceeded. Try again in 42 seconds.",
    "type": "rate_limit_error",
    "code": "rate_limit_exceeded",
    "param": null
  }
}
```

---

## 5. Client Exponential Backoff with Jitter

When a client receives an HTTP 429 or network error, retrying at fixed intervals causes the **Thundering Herd Problem** (thousands of clients retry at the exact same second, immediately knocking the server down again).

### 5.1 Full Jitter Exponential Backoff Formula
To eliminate synchronization, clients calculate backoff using exponential scaling combined with random uniform jitter:

$$t_{\text{sleep}} = \text{random}\left(0, \, \min(T_{\text{max}}, \, T_{\text{base}} \times 2^{\text{attempt}})\right)$$

```typescript
async function fetchWithExponentialBackoff(url: string, options: RequestInit, maxRetries = 5) {
  let attempt = 0;
  const baseDelay = 500; // 500 ms
  const maxDelay = 10000; // 10 seconds

  while (attempt < maxRetries) {
    const res = await fetch(url, options);

    if (res.status !== 429 && res.status < 500) {
      return res; // Success or client error (not retryable)
    }

    // Check if server gave an explicit Retry-After
    const retryAfterHeader = res.headers.get("Retry-After");
    let sleepMs: number;

    if (retryAfterHeader) {
      sleepMs = parseInt(retryAfterHeader, 10) * 1000;
    } else {
      // Full Jitter: random between 0 and min(maxDelay, base * 2^attempt)
      const maxInterval = Math.min(maxDelay, baseDelay * Math.pow(2, attempt));
      sleepMs = Math.random() * maxInterval;
    }

    console.warn(`[RateLimit] Retrying in ${Math.round(sleepMs)}ms (attempt ${attempt + 1}/${maxRetries})...`);
    await new Promise((resolve) => setTimeout(resolve, sleepMs));
    attempt++;
  }

  throw new Error("Maximum retry attempts exceeded.");
}
```
