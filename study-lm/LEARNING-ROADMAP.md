# Learning Roadmap — Mastering AI Engineering through AyushLM

This roadmap outlines the progressive conceptual milestones corresponding to each implementation phase of **AyushLM V1.0**.

---

## Phase 0: Foundations, Tooling & Mechanics (Current)
- [x] **Git Internals:** Content-addressable object database (blobs, trees, commits, tags), HEAD pointer, staging index, working tree.
- [x] **Command Line & Runtime Environments:** Windows PowerShell process models, PATH discovery, exit codes, and environment variables.
- [x] **LLM Inference Runtimes:** How Ollama wraps `llama.cpp` / `ggml`, manages local model registries, and serves HTTP endpoints.
- [x] **Probabilistic Text Generation:** Token prediction, auto-regressive generation, and why LLMs hallucinate plausible-sounding falsehoods.
- [x] **Baseline Evaluation:** Establishing baseline prompts to evaluate ungrounded models.

---

## Phase 1: Local Model Configuration & Sampling Mathematics
- [ ] **Transformer Architecture Deep-Dive:** Multi-head attention, rotary positional embeddings (RoPE), SwiGLU activations in Qwen3.
- [ ] **Logits, Softmax & Temperature:** Mathematical derivation of temperature scaling on probability distributions:
  $$P(w_i) = \frac{e^{z_i / T}}{\sum_j e^{z_j / T}}$$
- [ ] **Sampling Controls:** Top-k filtering, Top-p (nucleus) sampling, repetition penalty algorithms.
- [ ] **Ollama Modelfiles:** System prompts, parameter templating, runtime flags (`think: false`).

---

## Phase 2: Knowledge Engineering & RAG Mechanics
- [ ] **Parametric vs Non-Parametric Knowledge:** Why model weights should not store volatile facts.
- [ ] **Information Retrieval Fundamentals:** Inverted index, term frequency, stop-word elimination, Jaccard token similarity.
- [ ] **Context Window Budgeting:** Managing context limits ($2048$ tokens), calculating prompt overhead vs factual payload.
- [ ] **Anti-Prompt-Injection Defenses:** Delimited data formatting, system instruction priority, jailbreak resistance.

---

## Phase 3: Edge Computing & Modern API Architecture
- [ ] **Serverless Edge Computing:** V8 isolates vs containers, memory limits, cold-start characteristics (< 5ms).
- [ ] **Hono Framework:** Routing algorithms, Web Standards Request/Response pipelines, middleware chains.
- [ ] **Web Crypto API:** Cryptographic random generation, constant-time comparison, SHA-256 digest creation.
- [ ] **Cloudflare D1 & SQLite Internals:** B-trees, WAL mode, prepared statements, ACID guarantees at the edge.

---

## Phase 4: Modern Frontend Engineering
- [ ] **React 19 & Component Architecture:** Fiber reconciliation, state management, hooks lifecycle (`useState`, `useEffect`, `useCallback`).
- [ ] **Vite Bundler:** Native ESM, esbuild pre-bundling, Rollup production chunking, Hot Module Replacement (HMR).
- [ ] **Safe Markdown Rendering:** Abstract Syntax Trees (AST), XSS sanitization, code block syntax highlighting.

---

## Phase 5: Rigorous Evaluation & Benchmarking
- [ ] **Evaluation Methodologies:** Ground truth benchmarking, precision, recall, hallucination rate quantification.
- [ ] **Adversarial Testing:** Prompt leak probes, persona hijacking, unauthorized scope escalation testing.
- [ ] **Latency & Profiling:** Measuring time-to-first-token (TTFT), tokens-per-second (TPS), p50/p95 percentiles.

---

## Phase 6: Containers, llama.cpp & Cloud Economics
- [ ] **Linux Containers & Docker:** Namespaces, cgroups, layered union filesystems, multi-stage builds.
- [ ] **llama.cpp C++ Engine:** Direct CPU SIMD instructions (AVX2, AVX-512), GGUF binary format parser, HTTP server.
- [ ] **Serverless Cloud Run:** Concurrency controls, scale-to-zero autoscaling signals, IAM service accounts.
- [ ] **Cloud Economics:** Free-tier limits, request-based pricing, calculating egress and storage costs.
