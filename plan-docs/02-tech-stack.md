# 02 — Technology Stack Specification

## 1. Architectural Stack Selection

| Component Layer | Technology Chosen | Alternatives Evaluated | Selection Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript | Vue, Svelte, Next.js | Modern component ecosystem, strict type-safety, lightweight bundle without heavy SSR dependencies. |
| **Build Tool & Bundler** | Vite 6 | Webpack, Turbopack | Sub-second HMR, instant local startup, native ES modules support. |
| **Styling Engine** | Tailwind CSS 4 | Vanilla CSS, Styled Components | Utility-first, predictable styling, zero runtime CSS overhead, minimal payload. |
| **Edge API Gateway** | Hono.js on Cloudflare Workers | Express, FastAPI, NestJS | Ultra-low cold starts (< 5ms), global edge distribution, native Web Standards API (`fetch`, `Request`, `Response`, `Web Crypto`), built-in D1 bindings. |
| **Persistent Database** | Cloudflare D1 (SQLite) | Supabase (Postgres), PlanetScale, MongoDB | Serverless SQL native to Workers, zero idle cost, ACID transactions, relational data integrity, SQLite file compatibility for local dev. |
| **Local Inference (Historical Phase 1–5)** | Ollama (`ayushlm-v1` / Qwen3 0.6B) | LM Studio, vLLM, llama.cpp CLI | Preserved historically in repo/curriculum; retired from V1.0 active runtime (`OLLAMA_ENABLED=false`) via [ADR-024](./decisions/024-deferred-self-hosted-inference-and-qwen-discontinuation.md). |
| **Active V1.0 Inference Engine** | Groq Cloud (`openai/gpt-oss-20b`, `120b`) | Together, Fireworks, Cloud Run | Free-tier OpenAI-compatible API over Web `fetch` (`30 RPM / 1,000 RPD`); powers general conversation & approved public RAG cleanly alongside `$0` deterministic D1 routes. |
| **Deferred / Historical Container Option** | llama.cpp / Google Cloud Run | — | Discontinued for V1.0 per [ADR-024](./decisions/024-deferred-self-hosted-inference-and-qwen-discontinuation.md) to keep hosting 100% free-tier without payment activation. |
| **Cloud Hosting (App/Gateway)** | Cloudflare Pages + Functions + Workers | Vercel, Netlify | Zero-egress Service Binding (`AYUSHLM_API`) + D1 native edge SQL at `$0.00/mo`. |
| **Testing Framework** | Python `unittest` (Labs), Vitest (TS) | Jest, Pytest | Python `unittest` requires zero third-party dependencies for initial labs; Vitest provides native TypeScript execution and Vite config sharing. |

---

## 2. Dependency Management Rules

1. **Minimalism:** Every added dependency increases attack surface and maintenance burden. Avoid third-party packages for tasks easily solved with modern web standards (e.g. use native `crypto.subtle` instead of `bcrypt` or `crypto-js`).
2. **Explicit Verification:** Check compatibility with Python 3.14 and Node.js 24 before introducing any package.
3. **Dependency Register:** Maintain record of package versions, license terms, and purpose in the project documentation.
4. **Lockfile Integrity:** Commit `package-lock.json` and verify dependencies in CI using `npm ci`.
