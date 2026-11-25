# Study-LM — The AyushLM Knowledge Base & Curriculum

> *"To build an AI system, one must understand every abstraction layer from silicon and floating-point quantization to HTTP protocols and transformer attention heads."*

Welcome to **study-lm**, the dedicated educational track of the AyushLM project.
AyushLM is not just a software application—it is a comprehensive, production-grade learning journey covering AI engineering, full-stack software development, security, distributed databases, cloud architecture, and DevOps.

---

## 1. Study Track Principles
1. **No Magic Abstractions:** We never use a library, flag, or command without understanding how it operates internally.
2. **22-Point Concept Format:** Major chapters follow the rigorous 22-point standard (Definition, Why it exists, Internal mechanics, Math, Code walkthrough, Common mistakes, Interview questions, etc.).
3. **Verified Learning:** Concepts are categorized by their verification status:
   - `[Documented]` — Conceptual explanation completed.
   - `[Practiced]` — Run hands-on in terminal or lab code.
   - `[Verified]` — Validated through automated tests and experimental measurement.
   - `[Requires Revision]` — Needs deeper review or benchmarking.

---

## 2. Core Curriculum Index

| Chapter Module | Topic Focus | Status | Key Artifacts |
| :--- | :--- | :---: | :--- |
| [00-environment-and-tooling/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/00-environment-and-tooling/README.md) | Windows CLI, PowerShell, Git, Node, Python 3.14, Ollama runtime | `[Verified]` | Workstation setup, path resolution, CLI execution |
| [01-ai-and-ml-fundamentals/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/01-ai-and-ml-fundamentals/README.md) | Probabilistic generation, hallucination, parametric knowledge, grounding | `[Verified]` | Analysis of Experiment 2 hallucination |
| [02-nlp-and-conversational-ai/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/02-nlp-and-conversational-ai/README.md) | Unicode NFKC, JS `\b` Devanagari trap, compounding, bounded dialogue | `[Verified]` | Phase 5 normalizer & context state |
| [03-llm-fundamentals/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/03-llm-fundamentals/README.md) | Qwen3 0.6B architecture, 751.63M vs 0.6B parameter discrepancy, context | `[Verified]` | Parameter mathematical breakdown |
| [04-hybrid-intelligence-and-intent-routing/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/04-hybrid-intelligence-and-intent-routing/README.md) | Routes A–F neuro-symbolic routing, live D1 Route B table extractors | `[Verified]` | Phase 5 intent router & directAnswer |
| [05-ai-safety-and-guardrails/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/05-ai-safety-and-guardrails/README.md) | Prompt injection, bounded SSE stream sanitization, CSRF & PBKDF2 | `[Verified]` | Phase 5 guardrails & security audit |
| [06-model-inference/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/06-model-inference/README.md) | Sampling (`T=0.2`, `top_k=20`), KV prefill throughput, SSE TTFT profiling | `[Verified]` | Ollama `think: false` & temp sweep |
| [07-quantization-and-memory/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/07-quantization-and-memory/README.md) | GGUF format, Q4_K_M quantization mechanics, 8 GB RAM budgeting | `[Verified]` | Memory formulas and k-quantization details |
| [08-prompt-engineering/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/08-prompt-engineering/README.md) | Grounded prompt assembly, system prompt injection defenses, context budget | `[Verified]` | System prompts and grounding templates |
| [09-rag-and-retrieval/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/09-rag-and-retrieval/README.md) | RAG architecture, lexical vs semantic search, RAG vs Fine-Tuning | `[Verified]` | Context budgeting, Roman numerals, abstention |
| [10-python-and-ai-experiments/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/10-python-and-ai-experiments/README.md) | Baseline experiments 1, 2, 3: Ollama run, hallucination, thinking mode | `[Verified]` | Empirical logs & analysis |
| [11-javascript-and-typescript/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/11-javascript-and-typescript/README.md) | Modern TypeScript, strict mode, AST parsing, AST chunking algorithms | `[Verified]` | AST heading-aware chunker |
| [12-networking-and-http/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/12-networking-and-http/README.md) | TCP, TLS 1.3, HTTP/1.1 vs HTTP/2, SSE text/event-stream, Web Streams | `[Verified]` | Streaming SSE client and server reader |
| [13-backend-and-api-engineering/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/13-backend-and-api-engineering/README.md) | Serverless V8 isolates, Hono framework, RegExpRouter, onion middleware | `[Verified]` | Hono gateway in apps/gateway |
| [14-databases-and-sql/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/14-databases-and-sql/README.md) | Relational modeling, SQLite, B-Trees, indexes, schema migrations | `[Verified]` | Cloudflare D1 migrations & queries |
| [15-authentication-and-security/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/15-authentication-and-security/README.md) | Defense-in-depth, prompt injection, authorization boundaries | `[Verified]` | Access control verification tests |
| [16-applied-cryptography/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/16-applied-cryptography/README.md) | CSPRNG, Shannon entropy, SHA-256 vs PBKDF2, timing attacks | `[Verified]` | timingSafeEqual and key generation |
| [17-testing-and-evaluation/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/17-testing-and-evaluation/README.md) | Evaluation methodology, benchmark metrics, prompt evaluation harness | `[Verified]` | 30-case evaluation harness |
| [18-rate-limiting-and-distributed-systems/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/18-rate-limiting-and-distributed-systems/README.md) | Sliding window log, atomic batch transactions, RFC 6585 HTTP 429 | `[Verified]` | Atomic rate-limiting middleware |
| [19-frontend-and-ui-engineering/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/19-frontend-and-ui-engineering/README.md) | React 19, Fiber reconciliation, GPU glassmorphism, SSE Web Streams, XSS | `[Verified]` | apps/web & Playwright test harness |
| [20-browser-storage/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/20-browser-storage/README.md) | IndexedDB vs LocalStorage, Structured Clone, storage quota and eviction | `[Verified]` | ayushlm_chat_v1 IndexedDB database |
| [21-cloudflare-infrastructure/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/21-cloudflare-infrastructure/README.md) | Cloudflare Workers, Pages, D1 distributed SQL, Wrangler CLI | `[Verified]` | Edge deployment configuration |
| [22-multi-model-routing-and-provider-abstraction/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/22-multi-model-routing-and-provider-abstraction/README.md) | Capability-typed `ProviderRegistry`, lexicographic privacy routing | `[Verified]` | Phase 5B `registry.ts`, `capabilities.ts` |
| [23-git-and-github/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/23-git-and-github/README.md) | Git internals: blobs, trees, commits, HEAD, Conventional Commits | `[Verified]` | Branch strategy & repository governance |
| [24-reliability-failover-and-circuit-breaking/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/24-reliability-failover-and-circuit-breaking/README.md) | Circuit breakers, single-hop failover, pre-first-token SSE invariant | `[Verified]` | Phase 5B `fallback.ts` & Retry UI |
| [25-production-engineering/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/25-production-engineering/README.md) | Scale-to-zero, Cloud Run, cold start mitigation, production economics | `[Verified]` | Production deployment blueprint |
| [26-external-inference-apis-and-groq-integration/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/26-external-inference-apis-and-groq-integration/README.md) | Zero-SDK hosted Groq GPT-OSS APIs, fail-closed privacy, ZDR awareness | `[Verified]` | Phase 5B `groq.ts` & `privacyPolicy.ts` |
| [27-conversation-state-and-entity-tracking/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/27-conversation-state-and-entity-tracking/README.md) | Untruncated entity tracking, D1 project catalog, dialogue disambiguation | `[Verified]` | Phase 5B `projectInventory.ts` & `conversationState.ts` |
| [28-cost-and-quota-aware-ai-systems/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/28-cost-and-quota-aware-ai-systems/README.md) | Atomic D1 quota reservation, headroom margins, token reconciliation | `[Verified]` | Phase 5B `usage.ts` & `0003` D1 tables |
| [29-production-cloudflare-deployment-and-edge-networking/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/29-production-cloudflare-deployment-and-edge-networking/README.md) | Pages Functions, Service Bindings, first-party cookies, CORS & WAF | `[Verified]` | Phase 6 `functions/api/[[path]].ts` |
| [30-cloud-vs-self-hosted-inference-tradeoffs/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/30-cloud-vs-self-hosted-inference-tradeoffs/README.md) | Groq-only vs Qwen3/Cloud Run trade-offs, private D1 boundary & V2.0 | `[Verified]` | Phase 6 Groq-only architecture & ADRs |
| [31-api-integration-engineering/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/31-api-integration-engineering/README.md) | OpenAPI 3.1.0 contracts, SDKs, backend proxies, serverless forwarders | `[Verified]` | Phase 7 `docs/developers/openapi.yaml` |
| [32-multi-application-ai-architecture/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/32-multi-application-ai-architecture/README.md) | Centralized vs decentralized AI, embeddable widget engineering, CSP | `[Verified]` | Phase 7 `integrations/widget/` |
| [33-streaming-ai-applications-and-sse/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/33-streaming-ai-applications-and-sse/README.md) | Server-Sent Events (SSE), TTFT optimization, streaming sanitizers | `[Verified]` | Phase 7 streaming chat & widget |
| [34-cicd-and-release-engineering/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/34-cicd-and-release-engineering/README.md) | GitHub Actions CI/CD, Pages Functions working directory trap, smoke checks | `[Verified]` | Phase 7 `.github/workflows/` |
| [35-production-security-and-edge-hardening/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/35-production-security-and-edge-hardening/README.md) | PBKDF2 Web Crypto off-CPU tuning, CSRF, sliding rate limits, jailbreaks | `[Verified]` | Phase 7 edge security perimeter |
| [36-system-architecture-synthesis/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/36-system-architecture-synthesis/README.md) | Full architectural synthesis, seven-phase evolution, V1.0 lessons & V2.0 | `[Verified]` | Master Phase 7 synthesis chapter |

---

## 3. Reference Documents
- [LEARNING-ROADMAP.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/LEARNING-ROADMAP.md) — Comprehensive multi-phase learning plan.
- [LEARNING-LOG.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/LEARNING-LOG.md) — Chronological diary of topics learned and verified.
- [GLOSSARY.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/GLOSSARY.md) — Authoritative dictionary of 40+ AI and engineering terms.
- [QUESTIONS.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/study-lm/QUESTIONS.md) — Self-assessment exercises and technical interview Q&A.
