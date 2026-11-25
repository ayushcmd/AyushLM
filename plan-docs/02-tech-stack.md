# 02 — Technology Stack Specification

## 1. Architectural Stack Selection

| Component Layer | Technology Chosen | Alternatives Evaluated | Selection Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript | Vue, Svelte, Next.js | Modern component ecosystem, strict type-safety, lightweight bundle without heavy SSR dependencies. |
| **Build Tool & Bundler** | Vite 6 | Webpack, Turbopack | Sub-second HMR, instant local startup, native ES modules support. |
| **Styling Engine** | Tailwind CSS 4 | Vanilla CSS, Styled Components | Utility-first, predictable styling, zero runtime CSS overhead, minimal payload. |
| **Edge API Gateway** | Hono.js on Cloudflare Workers | Express, FastAPI, NestJS | Ultra-low cold starts (< 5ms), global edge distribution, native Web Standards API (`fetch`, `Request`, `Response`, `Web Crypto`), built-in D1 bindings. |
| **Persistent Database** | Cloudflare D1 (SQLite) | Supabase (Postgres), PlanetScale, MongoDB | Serverless SQL native to Workers, zero idle cost, ACID transactions, relational data integrity, SQLite file compatibility for local dev. |
| **Local Inference** | Ollama (`ayushlm-v1` / Qwen3 0.6B) | LM Studio, vLLM, llama.cpp CLI | Clean REST API, native Modelfile support, fast setup on Windows, light memory profile, privacy-locked local execution. |
| **Remote Text Inference (Phase 5B)** | Hosted Groq (`openai/gpt-oss-20b`, `120b`) | Together, Fireworks | Free-tier OpenAI-compatible API over Web `fetch`; handles general conversation/coding/math cleanly with strict privacy gates and automatic local fallback. |
| **Production Self-Hosted Inference** | llama.cpp server in Docker | Ollama in Docker, vLLM, Triton | Ultra-lean C++ runtime (~50MB container overhead vs multi-GB Python runtimes), high token throughput on CPU, precise memory control. |
| **Cloud Hosting (Inference)** | Google Cloud Run | AWS ECS, Modal, RunPod | Scale-to-zero compute (true 0 instances when idle), generous free tier (2M requests/month), request-based billing. |
| **Cloud Hosting (App/Gateway)** | Cloudflare Workers + Pages | Vercel, Netlify | Native integration with D1, generous free tier (100k requests/day), exceptional global edge performance. |
| **Testing Framework** | Python `unittest` (Labs), Vitest (TS) | Jest, Pytest | Python `unittest` requires zero third-party dependencies for initial labs; Vitest provides native TypeScript execution and Vite config sharing. |

---

## 2. Dependency Management Rules

1. **Minimalism:** Every added dependency increases attack surface and maintenance burden. Avoid third-party packages for tasks easily solved with modern web standards (e.g. use native `crypto.subtle` instead of `bcrypt` or `crypto-js`).
2. **Explicit Verification:** Check compatibility with Python 3.14 and Node.js 24 before introducing any package.
3. **Dependency Register:** Maintain record of package versions, license terms, and purpose in the project documentation.
4. **Lockfile Integrity:** Commit `package-lock.json` and verify dependencies in CI using `npm ci`.
