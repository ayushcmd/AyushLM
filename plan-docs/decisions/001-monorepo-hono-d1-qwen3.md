# ADR-001: Architectural Foundation — Monorepo, Hono Gateway, Cloudflare D1 & Qwen3 0.6B

- **Status:** Accepted
- **Date:** 2026-11-24
- **Decision Makers:** Ayush Raj (`ayushcmd`)

---

## 1. Context & Problem Statement
AyushLM requires a scalable, low-latency, and zero-idle-cost architecture capable of serving personal chat, external portfolio widgets, and developer API requests. The developer machine is a Windows PC with 8 GB RAM, requiring lean tooling that leaves ample memory headroom while mirroring modern production cloud patterns.

---

## 2. Alternatives Considered
1. **Python Monolith (FastAPI + SQLite + vLLM on VPS):**
   - *Pros:* Familiar Python ecosystem, easy fast prototyping.
   - *Cons:* Continuous monthly VPS cost ($20-$50/month), high idle memory footprint, heavy Docker images.
2. **Next.js Full-Stack App (Vercel + Supabase Postgres):**
   - *Pros:* Unified React frontend and backend.
   - *Cons:* Vendor lock-in, sluggish local cold starts, heavy node_modules, SSR complexity unnecessary for static portfolio embedding.
3. **Decoupled Edge Gateway + Scale-to-Zero Inference (Hono + Workers + D1 + Cloud Run llama.cpp):**
   - *Pros:* Instant sub-millisecond edge routing, zero idle server cost, SQLite-compatible relational database, high-throughput C++ inference runtime.

---

## 3. Decision
Adopt the decoupled edge architecture:
- **Monorepo:** Organized into `apps/gateway` (Hono Worker), `apps/web` (React UI), `labs/` (Python experiments), and `services/inference` (Docker container).
- **Backend:** Hono.js on Cloudflare Workers for edge execution and Web Crypto API.
- **Storage:** Cloudflare D1 for durable, serverless relational data.
- **Base Model:** Quantized Qwen3 0.6B (Q4_K_M) via Ollama locally and llama.cpp in production.

---

## 4. Consequences & Trade-offs
- **Positive:** True scale-to-zero compute with $0.00 idle cost, robust type-safety across TypeScript apps, lightweight local memory profile (< 1.5 GB total).
- **Negative:** Cold starts of ~10s on Cloud Run when waking from zero instances; edge Workers cannot directly reach local Ollama without local tunneling during dev. Local dev runs Wrangler locally to bind to local Ollama.
