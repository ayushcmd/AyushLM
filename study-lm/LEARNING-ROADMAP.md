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

## Phase 2: Knowledge Engineering & RAG Mechanics (Next)
- [ ] **Parametric vs Non-Parametric Knowledge:** Formalizing knowledge lifecycle in database storage.
- [ ] **Information Retrieval Fundamentals:** Cross-script Devanagari transliteration tags, token similarity ranking, BM25.
- [ ] **Context Window Budgeting:** Dynamic context sizing with strict token quotas.
- [ ] **Cloudflare D1 & SQLite Migrations:** Relational schema creation and local Wrangler emulation.

---

## Phase 3: Edge Computing & Modern API Architecture
- [ ] **Serverless Edge Computing:** V8 isolates vs containers, cold starts (< 5ms).
- [ ] **Hono Framework:** Web Standards Request/Response pipelines and middleware chains.
- [ ] **Web Crypto API:** SHA-256 API key hashing, constant-time comparisons.
- [ ] **OpenAI Compatibility:** `/v1/models` and `/v1/chat/completions` contract testing.

---

## Phase 4: Modern Frontend Engineering
- [ ] **React 19 & Component Architecture:** Vite, Tailwind CSS, streaming chat UI, owner dashboard.

---

## Phase 5: Production Evaluation & Optimization
- [ ] **Automated Regression Suite:** 30+ prompt regression gate in CI/CD.

---

## Phase 6: Containers, llama.cpp & Cloud Economics
- [ ] **llama.cpp Docker Container:** Alpine Linux, GGUF mounting, Cloud Run scale-to-zero.
