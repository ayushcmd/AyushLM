# Learning Roadmap — Mastering AI Engineering through AyushLM

This roadmap outlines the progressive conceptual milestones corresponding to each implementation phase of **AyushLM V1.0**.

---

## Phase 0: Foundations, Tooling & Mechanics (Completed)
- [x] **Git Internals:** Content-addressable object database (blobs, trees, commits, tags), HEAD pointer, staging index, working tree.
- [x] **Command Line & Runtime Environments:** Windows PowerShell process models, PATH discovery, exit codes, and environment variables.
- [x] **LLM Inference Runtimes:** How Ollama wraps `llama.cpp` / `ggml`, manages local model registries, and serves HTTP endpoints.
- [x] **Probabilistic Text Generation:** Token prediction, auto-regressive generation, and why LLMs hallucinate plausible-sounding falsehoods.
- [x] **Baseline Evaluation:** Establishing baseline prompts to evaluate ungrounded models.

---

## Phase 1: Local Model Configuration, Evaluation & Performance (Completed)
- [x] **Transformer Architecture Deep-Dive:** GQA attention heads ($H_q=16, H_{kv}=8$), SwiGLU FFN ($d_{ff}=3072$), untied embedding tables ($311\text{M}$ params), total parameter count derivation ($751.63\text{M}$).
- [x] **Inference Lifecycle:** Prefill parallel processing vs autoregressive decoding loop, KV cache memory footprint ($235.9\text{ MB}$ for 2048 tokens).
- [x] **Logits, Softmax & Temperature:** Mathematical derivation of temperature scaling on probability distributions:
  $$P(w_i) = \frac{\exp(z_i / T)}{\sum_j \exp(z_j / T)}$$
- [x] **Thinking Mode Control:** Bypassing chain-of-thought overhead using `"think": false` in API payloads.
- [x] **Evaluation Methodology:** 30-case evaluation suite measuring factual accuracy, hallucination rate, abstention accuracy, and authorization correctness independently.
- [x] **Comparative Evaluation:** Empirical comparison showing RAG increases pass rate from 20.0% to 70.0% and slashes hallucination rate from 13.3% to 3.3%.
- [x] **Performance Benchmarking:** Streaming TTFT (180ms), generation speed (36.1 TPS), client vs server latency, percentile estimation stability.
- [x] **AI Security Foundations:** Defense-in-depth, prompt injection, and why system prompts are not security boundaries.

---

## Phase 2: Knowledge Engineering, RAG Mechanics & Database Foundation (Completed)
- [x] **Parametric vs Non-Parametric Knowledge:** Decoupling knowledge updates from model retraining via external relational storage.
- [x] **Heading-Aware Semantic Chunking:** AST-based document partitioning preserving tables and hierarchical ancestor breadcrumbs.
- [x] **The Global Subject Anchor Problem:** Topical discrimination algorithms separating persona tokens (`ayush`, `raj`) from subject tokens.
- [x] **Multilingual Alias Indexing:** Cross-script Devanagari transliteration, NFKC Unicode normalization, and phonetic synonym matching.
- [x] **Relational Schema Design & D1 Migrations:** SQLite relational tables (`knowledge_records`, `knowledge_tags`, `knowledge_aliases`), composite B-Tree indexes, and incremental content-hash synchronization.
- [x] **Defensive Context Isolation:** SQL-level access control enforcement (`WHERE access_level = 'public'`) preventing prompt injection leaks.

---

## Phase 3: Edge Computing, Modern API Gateway, Cryptography & Streaming (Completed)
- [x] **Serverless Edge Runtimes:** V8 isolates vs containers, sub-5ms cold starts, and global request routing.
- [x] **Hono Framework Architecture:** Onion middleware pipelines, typed contexts (`c.env`, `c.req`), and $O(1)$ compiled `RegExpRouter` trees.
- [x] **Real-Time Streaming Protocols:** Server-Sent Events (SSE) `text/event-stream` wire framing, Web Streams API backpressure, and client `AbortSignal` cancellation.
- [x] **Applied Cryptography:** CSPRNG entropy ($H(X) = 256\text{ bits}$), fast digests (SHA-256) for machine keys vs slow KDFs (PBKDF2 with 100,000 iterations) for passwords.
- [x] **Side-Channel Defense:** Constant-time verification (`timingSafeEqual`) eliminating nanosecond timing leakage vulnerabilities.
- [x] **Structured API Key Lifecycle:** Two-component keys (`aylm_<env>_<keyId>_<secret>`), $O(1)$ prefix index lookups, one-time disclosure, revocation, and atomic rotation.
- [x] **Distributed Rate Limiting:** Atomic sliding-window event logging in SQLite/D1, RFC 6585 HTTP 429 semantics, and client exponential backoff with full jitter.
- [x] **Client-Side Storage Architecture:** Browser storage comparison (Cookies, LocalStorage, IndexedDB), avoiding synchronous UI frame drops, and transactional chat persistence.
- [x] **OpenAI API Specification Compatibility:** `/v1/models`, `/v1/chat/completions` (JSON and SSE formats), and decoupled `InferenceProvider` abstractions.

---

## Phase 4: Modern Frontend Engineering & Studio UI (Next)
- [ ] **React 19 & Component Architecture:** Vite, Tailwind CSS, monochromatic Graphite Glass theme, Lucide icons.
- [ ] **Real-Time Chat Interface:** ChatGPT-style streaming interface, markdown rendering, code block syntax highlighting.
- [ ] **Local History Management:** IndexedDB integration via Dexie/idb, thread branching, client-side export (JSON/Markdown).
- [ ] **Owner Admin Studio:** Single-owner authentication modal, knowledge explorer/editor, API key generator/rotator, telemetry analytics charts.

---

## Phase 5: Production Evaluation & Optimization
- [ ] **Automated Regression Suite:** 30+ prompt regression gate in CI/CD.
- [ ] **Empirical Latency Tuning:** Optimizing TTFT and prompt prefill caching.

---

## Phase 6: Containers, llama.cpp & Cloud Economics
- [ ] **llama.cpp Docker Container:** Alpine Linux, GGUF mounting, Cloud Run scale-to-zero.
- [ ] **Zero-Cost Production Deployment:** Cloudflare Pages + Workers + D1 + scale-to-zero backend.
