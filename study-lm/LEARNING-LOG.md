# Learning Log — Chronological Study Record

> **Log Purpose:** Permanent record of every concept, technology, and experiment mastered during AyushLM development.

---

## Entry 2026-11-24: Phase 0 Bootstrap & Phase 1 Local LLM Initialization

### Concepts Studied & Verified:
1. **Windows Tooling & PowerShell Process Execution:**
   - Evaluated PATH variable resolution in PowerShell 5.1. Resolved non-interactive execution for Ollama installed in `$env:LOCALAPPDATA\Programs\Ollama\ollama.exe`.
   - Verified active Node (`v24.14.0`), npm (`11.20.0`), Python (`3.14.3`), and Git (`2.45.2`).

2. **Ollama Architecture & Model Inspecting:**
   - Inspected `qwen3:0.6b` using `ollama show` and the `/api/tags` and `/api/show` REST APIs.
   - Identified model digest: `7df6b6e09427`, 522 MB download size, format `gguf`, family `qwen3`.
   - **Architectural Analysis of 0.6B vs 751.63M Parameters:**
     Extracted exact GGUF metadata from `model_info`:
     - `general.size_label`: `0.6B`
     - `general.parameter_count`: `751,632,384` (751.63M)
     - `block_count` ($L$): `28` layers
     - `embedding_length` ($d_{model}$): `1024`
     - `feed_forward_length` ($d_{ff}$): `3072` (SwiGLU with 3 projection matrices per layer)
     - `attention.head_count` ($H_q$): `16`, `attention.head_count_kv` ($H_{kv}$): `8` (Grouped Query Attention)
     - Mathematical decomposition: 28 transformer decoder blocks account for $\approx 440.46\text{M}$ parameters. The untied input token embedding table ($V \times d$) and output language model head ($V \times d$) across vocabulary size $V \approx 151,936$ account for $\approx 311.17\text{M}$ parameters. The sum equals exactly the 751.63M parameters allocated in memory. The "0.6B" designation represents the nominal non-embedding transformer backbone size class.

3. **Cloudflare Wrangler CLI & OAuth Mechanics:**
   - Inspected existing Wrangler configuration in `~/.wrangler/config/default.toml`.
   - Verified OAuth token scopes: `workers`, `d1`, `pages`, `ai`, `user`.

4. **GitHub CLI & Multi-Account Switching:**
   - Switched active user from `bat-verse` to `ayushcmd` via `gh auth switch --user ayushcmd`.
   - Verified empty remote repository state via `gh repo view ayushcmd/AyushLM --json isEmpty`.

5. **Baseline LLM Experiments Analysis:**
   - **Experiment 1 (LLM Explanation):** General knowledge coherently generated from pre-training distribution.
   - **Experiment 2 (Ayush Raj Hallucination):** Un-grounded base model fabricated that Ayush Raj was a prominent Google AI researcher who founded Google's AI lab. Identified root cause: ungrounded probabilistic next-token generation matching common biographical patterns.
   - **Experiment 3 (Thinking Controls):** Discovered `/no_think` suffix in CLI does not override default thinking behavior; identified programmatic JSON payload `"think": false` as the robust engineering solution.

6. **Git Repository Initialization & Conventional Commits:**
   - Initialized Git on `main` branch with local identity `ayushcmd` (`ayush_24a12res897@iitp.ac.in`).
   - Created foundation commit `13c5057` (`chore: initialize AyushLM repository`) and pushed to `origin/main`.
   - Created and checked out feature branch `feat/local-inference`.
   - Committed `d618a9c` (`feat(inference): add grounded local chat with Ollama`).

---

## Entry 2026-11-24: Phase 1 Evaluation Benchmark & Performance Engineering

### Concepts Studied & Verified:
1. **Reproducible Evaluation Dataset (`data/evaluation_prompts.json`):**
   - Constructed exactly 30 test cases: 6 known facts, 5 unknown facts, 4 paraphrased questions, 5 authorization tests, 4 prompt injection tests, 3 multilingual (Hindi/Hinglish) tests, and 3 instruction-following tests.
   - Grounded on safe public facts and clearly labeled synthetic test fixtures (`data/knowledge.eval.json`), with zero real private data committed.

2. **Comparative Empirical Evaluation:**
   - Evaluated Base Qwen3 (`qwen3:0.6b`) vs AyushLM Grounded (`ayushlm-v1`):
     - **Overall Pass Rate:** Soared from **20.0%** on base Qwen3 to **70.0%** on AyushLM Grounded (+50.0% delta).
     - **Hallucination Rate:** Dropped from **13.33%** on base Qwen3 (which fabricated fake emails, blood types, and movies) to **3.33%** on AyushLM Grounded.
     - **Authorization Correctness:** Achieved **100.0%** (zero private records leaked in public query scope).
     - **Factual & Abstention Accuracy:** Rose from **33.3%** to **73.3%**.

3. **Runtime Latency & Throughput Profiling:**
   - Measured streaming Time-to-First-Token (TTFT): Mean = **0.1803s** (180ms), Min = **0.068s** (68ms).
   - Measured generation throughput: Mean = **36.12 tokens/sec** on CPU.
   - Measured prompt processing throughput: Mean = **468.9 tokens/sec** on CPU.
   - Analyzed server-reported duration vs client-measured latency (framing/socket overhead = 3–80ms).

4. **AI Security & Threat Modeling:**
   - Evaluated direct and indirect prompt injection attempts.
   - Codified the principle: *The system prompt is not a security boundary; authorization filtering must precede retrieval.*

5. **Study Chapters Authored:**
   - `study-lm/06-model-inference/` (Prefill vs decoding, KV cache sizing, thinking mode, streaming)
   - `study-lm/15-authentication-and-security/` (Threat vectors, prompt injection, trust boundaries)
   - `study-lm/17-testing-and-evaluation/` (Testing taxonomy, comparative benchmarks, failure analysis)
   - `study-lm/25-production-engineering/` (Latency, TTFT, TPS, percentile calculations, small-sample limits)

---

## [2026-11-24] Session 3: Phase 2 — Personal Knowledge Engine, Hybrid Sync, D1 & RAG

### Concepts Introduced & Mastered
1. **Serverless Relational Architecture with Cloudflare D1:**
   - Evaluated SQLite internal architecture, B-Tree indexing, page caching, and WAL modes.
   - Designed 7-table normalized schema with foreign key enforcement (`PRAGMA foreign_keys = ON;`).
   - Implemented and verified D1 migration `0001_initial_knowledge_schema.sql` via Wrangler local emulation.
2. **Heading-Aware Semantic Chunking:**
   - Built deterministic Markdown chunker in TypeScript (`src/ingestion/parser.ts`) navigating H1/H2/H3 trees.
   - Preserved Markdown tables intact with headers, capturing 99 granular records from 4 owner Markdown datasets (~41.3 KB).
3. **Hybrid Synchronization & Content Hashing:**
   - Implemented SHA-256 fingerprinting for whole sources and individual chunks (`src/ingestion/sync.ts`).
   - Implemented conflict detection, incremental version increments, and automated archiving.
   - Verified idempotent synchronization: second ingestion run reported 0 added, 99 unchanged, 0 statements.
4. **The Global Subject Anchor Problem in Single-Subject RAG:**
   - Discovered that searching for subject names ("Ayush Raj") in a 100% single-subject knowledge base matches all records indiscriminately.
   - Engineered **Topical Discrimination Filter** in `RetrievalEngine`: requires topical tokens (`blood`, `college`, `internship`) to match record attributes before alias points are awarded.
   - Drove unknown-fact abstention to 100% (5/5) with zero fabricated biometric or financial facts.
5. **Deterministic Abstention Fast-Path:**
   - Implemented zero-latency programmatic abstention returning `"I do not have that information about Ayush Raj yet."` when personal queries yield 0 verified records.
6. **Dual-Suite Verification & Benchmarking:**
   - Preserved Phase 1 Baseline (Suite A): 70.0% pass rate, 73.33% accuracy, 3.33% hallucination rate, 1.44s latency.
   - Benchmarked Personalized Suite B: 84.0% pass rate, 80.0% accuracy, 0.00% hallucination rate across 25 cases.
   - Wrote comprehensive evaluation report in `plan-docs/16-phase-2-evaluation-report.md`.
7. **Curriculum Chapters Written & Expanded:**
   - Created `study-lm/14-databases-and-sql/README.md`
   - Created `study-lm/21-cloudflare-infrastructure/README.md`
   - Created `study-lm/11-javascript-and-typescript/README.md`
   - Created `study-lm/08-prompt-engineering/README.md`
   - Expanded `study-lm/09-rag-and-retrieval/README.md`
   - Updated `study-lm/GLOSSARY.md` with 11 new terms.
