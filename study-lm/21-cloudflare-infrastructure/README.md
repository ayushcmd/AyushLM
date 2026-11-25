# 21 — Cloudflare Serverless Edge Infrastructure & D1 (AyushLM Curriculum)

> **Focus:** Cloudflare Workers runtime, V8 Isolate architecture, Cloudflare D1 distributed SQLite, Wrangler tooling, environment bindings, and edge performance economics.

---

## 1. Cloudflare Workers Architecture: V8 Isolates vs. Containers

Traditional cloud infrastructure (AWS EC2, Docker containers, Kubernetes) virtualizes either hardware or the operating system kernel:

```mermaid
flowchart TD
    subgraph Traditional["Container / VM Virtualization"]
        HostOS["Host OS"]
        DockerEngine["Container Engine (Docker/containerd)"]
        GuestOS["Container Guest Filesystem & Binaries (100MB - 1GB)"]
        NodeRuntime["Node.js Runtime Engine (30MB RAM)"]
        AppCode1["Application Code"]
        HostOS --> DockerEngine --> GuestOS --> NodeRuntime --> AppCode1
    end

    subgraph ServerlessEdge["Cloudflare V8 Isolates"]
        RustWorkerD["workerd C++ / Rust Runtime"]
        Isolate1["V8 Isolate 1 (AyushLM Gateway) ~5MB RAM"]
        Isolate2["V8 Isolate 2 (Tenant B) ~5MB RAM"]
        Isolate3["V8 Isolate 3 (Tenant C) ~5MB RAM"]
        RustWorkerD --> Isolate1
        RustWorkerD --> Isolate2
        RustWorkerD --> Isolate3
    end
```

### 1.1 Cold Start Comparison
- **Virtual Machines / Containers:** Require booting the OS kernel, starting systemd, mounting layers, and launching the language runtime. Cold start: **500 ms – 15 seconds**.
- **V8 Isolates:** Lightweight sandboxes executing within a single shared V8 engine process. Starting an isolate requires creating a memory context: **< 5 milliseconds**.

---

## 2. Cloudflare D1: Globally Distributed Serverless SQLite

### 2.1 Storage & Replication Model
Cloudflare D1 runs SQLite on Cloudflare's global edge network:
- **Primary Read/Write Location:** A primary SQLite database instance handles transactional writes with strict ACID compliance.
- **Edge Read Replication:** Read queries are replicated to hundreds of edge data centers worldwide via Cloudflare's network, ensuring sub-10ms read latency for callers near users.
- **Zero Egress Pricing:** Unlike traditional cloud providers who charge $0.09 per gigabyte of outbound network data, Cloudflare D1 and Workers have **zero egress fees**, enabling sustainable personal AI hosting.

### 2.2 Local Emulation with Wrangler
During development, Cloudflare provides `wrangler` which uses `workerd` (the open-source Workers runtime) and miniflare to emulate D1 locally using native SQLite:
- Local database file path:
  `apps/gateway/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/<hash>.sqlite`
- Commands execute with bit-for-bit identical SQL semantics locally (`--local`) before remote production deployment (`--remote`).

---

## 3. Environment Bindings in Hono

In Cloudflare Workers, resources (databases, KV stores, R2 buckets) are exposed to the request handler through **Environment Bindings** rather than global variables or environment variable connection strings:

```typescript
export interface Env {
  DB: D1Database; // Injected D1 Database Binding
  ENVIRONMENT?: string;
  OLLAMA_BASE_URL?: string;
}

const app = new Hono<{ Bindings: Env }>();

app.get('/api/v1/knowledge', async (c) => {
  // Access the bound database directly through the context
  const stmt = c.env.DB.prepare('SELECT id, title FROM knowledge_records WHERE visibility = ?');
  const results = await stmt.bind('public').all();
  return c.json(results);
});
```

This ensures isolation: each request isolate accesses strictly authorized platform capabilities without leaking sockets or credentials across requests.

---

## 4. Phase 6 Production Architecture: Service Bindings, CPU Limits & Remote D1

### 4.1 Worker Service Bindings (`AYUSHLM_API`)
Instead of making a slow public HTTP round-trip from Cloudflare Pages Functions to `https://ayushlm-api.ayushcmd08.workers.dev`, `apps/web/wrangler.toml` wires a **Service Binding**:
- Internal zero-egress IPC between `ayushlm` Pages Functions (`apps/web/functions/api/[[path]].ts`) and the `ayushlm-api` Worker isolate.
- Preserves first-party origin (`https://ayushlm.pages.dev`) for `HttpOnly; Secure; SameSite=Lax` authentication cookies while keeping `X-Forwarded-Host` intact for CSRF verification.

### 4.2 Workers Free `10 ms` CPU Time vs. Wall-Clock Time
Cloudflare Workers Free enforces a strict **`10 ms` CPU computation ceiling** per request, **excluding async I/O wait time** (Cloudflare D1 round-trips, remote `fetch()` to Groq, SSE stream waits):
- JSON routing, Hono middleware, and SQLite retrieval consume `< 1–2 ms` of CPU time.
- Live Phase 6 verification confirmed `POST /auth/login` (`100,000`-iteration `PBKDF2-HMAC-SHA512`) completed without triggering Cloudflare Error `1102` (CPU exceeded), running at `789–832 ms` total wall-clock latency over HTTPS.

### 4.3 Remote D1 HTTP Execution vs. Local SQLite Transactions
Local `wrangler d1 execute --local` opens Miniflare SQLite directly and permits explicit `BEGIN TRANSACTION; ... COMMIT;` statements. Remote `wrangler d1 execute --remote --file` sends SQL batches across Cloudflare's transactional HTTP D1 API, which rejects explicit `BEGIN TRANSACTION` syntax—requiring CLI support (`--remote`) to stream clean non-wrapped batches (`1,962` statements executed in `61.51 ms` on APAC/SIN).

### 4.4 Encrypted Secrets vs. Public `[vars]`
Non-secret defaults live in `[env.production.vars]` (`ENVIRONMENT`, `OLLAMA_ENABLED`, `ALLOWED_ORIGINS`), while `GROQ_API_KEY`, `OWNER_PASSWORD_SALT`, and `OWNER_PASSWORD_HASH` are uploaded via `wrangler secret put --env production` and injected strictly into backend Worker memory at runtime.
