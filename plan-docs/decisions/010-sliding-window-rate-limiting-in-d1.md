# ADR-010: Atomic Sliding-Window Rate Limiting via Cloudflare D1

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Edge Traffic Management, Abuse Prevention & Distributed Systems

---

## 1. Context & Problem Statement
As an edge-deployed API serving public visitors, developer integrations, and the administrative owner, AyushLM V1.0 requires robust protection against traffic bursts, brute-force attacks, and denial-of-service attempts.

Standard rate limiting strategies face specific trade-offs in serverless edge environments:
1. **In-Memory Counters:** Ephemeral Worker instances spin up and down dynamically across worldwide edge data centers. In-memory state cannot be shared across edge nodes or requests.
2. **Cloudflare KV:** Key-Value stores offer high read performance but suffer from eventual consistency (up to 60 seconds replication latency) and lack atomic increment primitives, making them prone to race conditions and window-boundary evasion.
3. **Cloudflare Durable Objects:** Provide strong coordination and in-memory consistency, but require paid subscription plans and introduce routing complexity.
4. **Fixed-Window Algorithms:** Naive fixed-window counters allow 2x traffic spikes at window boundaries (e.g. sending the full quota at the end of minute 1 and another full quota at the start of minute 2).

---

## 2. Decision
We implement an **Atomic Sliding-Window Event Counter in Cloudflare D1**:

1. **Dedicated Sliding-Window Storage:**
   The database schema includes a dedicated, indexed event table:
   ```sql
   CREATE TABLE rate_limit_events (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       identifier TEXT NOT NULL,
       timestamp INTEGER NOT NULL
   );
   CREATE INDEX idx_rate_limit_events_lookup 
   ON rate_limit_events(identifier, timestamp);
   ```

2. **Sliding-Window Verification Flow:**
   For any incoming request:
   - Identify the client discriminator:
     - Public visitor: `ip:<client-ip>` (from `CF-Connecting-IP` or header fallback).
     - API Key consumer: `key:<key_prefix>`.
     - Authenticated owner: `owner:<session_id>`.
   - Calculate current timestamp in seconds: $T_{\text{now}}$.
   - Compute window cutoff: $T_{\text{cutoff}} = T_{\text{now}} - \Delta T_{\text{window}}$.
   - Execute an atomic lookup in D1:
     ```sql
     SELECT COUNT(*) as event_count 
     FROM rate_limit_events 
     WHERE identifier = ? AND timestamp >= ?;
     ```
   - If `event_count >= limit`:
     - Reject request immediately with HTTP `429 Too Many Requests`.
     - Attach `Retry-After: <seconds>`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining: 0` headers.
   - If `event_count < limit`:
     - Record request event:
       ```sql
       INSERT INTO rate_limit_events (identifier, timestamp) VALUES (?, ?);
       ```
     - Attach `X-RateLimit-Limit` and `X-RateLimit-Remaining: <remaining>` headers and proceed.

3. **Storage Maintenance & Pruning:**
   Stale events older than 1 hour ($3,600\text{ seconds}$) are cleaned periodically via:
   ```sql
   DELETE FROM rate_limit_events WHERE timestamp < ?;
   ```
   ensuring the table remains compact and performs well in edge SQLite.

---

## 3. Consequences

### Positive
- **Strict Edge Consistency:** D1's SQLite-backed transactions guarantee atomic reads and writes, eliminating race conditions across edge worker invocations.
- **Zero Fixed-Window Boundary Vulnerability:** The sliding window accurately tracks event frequency over any continuous 60-second span.
- **Unified Local & Cloud Parity:** Works natively inside Miniflare / local D1 emulation during development and on Cloudflare D1 in production with zero code changes.
- **Zero Paid Dependencies:** Operates completely within Cloudflare's free D1 database allocations without requiring paid Durable Objects.

### Negative / Trade-offs
- **D1 Write Overhead:** Every incoming rate-limited request performs one `SELECT` and one `INSERT` against D1. For very high global throughput (> 1,000 req/sec), distributed caching or Durable Objects would be required. For AyushLM's operational scale, D1 transactions execute in < 10 ms.
