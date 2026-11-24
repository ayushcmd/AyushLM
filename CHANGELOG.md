# Changelog

All notable changes to **AyushLM** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added (Phase 2 — Personal Knowledge Engine, Hybrid Sync & D1 Database)
- **Protected Dataset Storage:** Added `.gitignore` rules for `ayush_datasets/` and personalized evaluation outputs; verified 0 secrets in owner Markdown files.
- **Monorepo Gateway Foundation:** Configured root npm workspaces (`apps/*`) and initialized `apps/gateway` with Hono, Zod, Cloudflare Workers types, Wrangler, and Vitest.
- **Dependency Register:** Authored `plan-docs/15-dependency-register.md` recording all runtime, development, and external tool dependencies with license and security postures.
- **Cloudflare D1 Relational Schema:** Authored and applied `apps/gateway/migrations/0001_initial_knowledge_schema.sql` creating 7 normalized tables (`knowledge_sources`, `knowledge_records`, `knowledge_tags`, `knowledge_aliases`, `sync_conflicts`, `api_keys`, `request_logs`) with foreign keys and B-Tree indexes.
- **Heading-Aware Markdown Parser:** Implemented `apps/gateway/src/ingestion/parser.ts` supporting H1/H2/H3 traversal, table integrity preservation, deterministic slugging, tag extraction, and multilingual alias generation.
- **Hybrid Synchronization Engine:** Implemented `apps/gateway/src/ingestion/sync.ts` computing SHA-256 digests, detecting modifications, managing incremental versions, handling conflict tracking, and executing idempotent updates.
- **Knowledge Ingestion CLI:** Implemented `apps/gateway/src/ingestion/cli.ts` (`npm run knowledge:ingest`); successfully ingested 99 active records across 4 owner datasets into local D1.
- **Multilingual Retrieval Engine:** Implemented `apps/gateway/src/retrieval/normalizer.ts` (NFKC normalization, multilingual stopwords, Hindi detection) and `apps/gateway/src/retrieval/engine.ts` with Topical Discrimination Filtering and cross-script alias matching.
- **Deterministic Abstention & Prompt Protection:** Implemented `apps/gateway/src/retrieval/context.ts` providing sub-millisecond deterministic abstention (`"I do not have that information about Ayush Raj yet."`), context budgeting ($\le 1200$ tokens), and strict XML delimiter defense against prompt injection.
- **Vitest & Python Test Suites:** Authored 4 TypeScript test suites in `apps/gateway/tests/` (15/15 passed); verified all 15 Python unit tests continue to pass.
- **Personalized Evaluation Benchmark:** Implemented `labs/evaluation/evaluate_personalized.py` running Suite B (25 personalized cases): achieved 84.0% pass rate, 0.00% hallucination rate, and 100% unknown-fact abstention.
- **Empirical Evaluation Report:** Authored `plan-docs/16-phase-2-evaluation-report.md` comparing Phase 1 Baseline (Suite A) with Phase 2 Personalized (Suite B).
- **Curriculum Expansion (`study-lm/`):**
  - `14-databases-and-sql/` (RDBMS, SQLite architecture, B-Tree indexing math, prepared statements, ACID)
  - `21-cloudflare-infrastructure/` (V8 Isolates vs containers, Cloudflare D1, Wrangler emulation, environment bindings)
  - `11-javascript-and-typescript/` (Structural typing, runtime Zod validation, repository pattern)
  - `08-prompt-engineering/` (In-context learning, context budgeting, delimiter injection defense)
  - `09-rag-and-retrieval/` (Heading-aware chunking, Global Subject Anchor problem, topical discrimination)
  - `GLOSSARY.md` (11 new terms added) and `LEARNING-LOG.md` updated.
- **Architectural Decision Records:**
  - `plan-docs/decisions/003-d1-operational-source-of-truth.md` (ADR-003)
  - `plan-docs/decisions/004-heading-aware-chunking-strategy.md` (ADR-004)

---

## [1.0.0-alpha.0] - 2026-11-24

### Added (Phase 1 — Local LLM Foundation & Evaluation Suite)
- Custom Ollama model `ayushlm-v1` compiled with anti-hallucination system prompt, $T=0.3$, and 2,048 context.
- Reproducible 30-case evaluation dataset in `data/evaluation_prompts.json` across 7 testing categories.
- Test fixtures in `data/knowledge.eval.json` with safe public records and synthetic private test fixtures.
- Evaluation and benchmarking harness in `labs/evaluation/` (`evaluate.py`, `benchmark.py`, `metrics.py`).
- Unit test suite expanded with `tests/test_evaluation.py` (15/15 tests passing).
- Comprehensive empirical evaluation report in `plan-docs/14-phase-1-evaluation-report.md`.
- In-depth study curriculum chapters in `study-lm/06-model-inference`, `study-lm/15-authentication-and-security`, `study-lm/17-testing-and-evaluation`, `study-lm/25-production-engineering`.

### Changed
- Refined evaluation terminology across all documentation to clearly distinguish unit test pass rate, live inference pass rate, factual accuracy, hallucination rate, groundedness, abstention accuracy, authorization correctness, and response latency.
- Mathematically verified and documented the nominal 0.6B tag vs 751.63M parameter count discrepancy using direct GGUF metadata.

### Added (Phase 0 — Project Foundation)
- Initial repository foundation, planning architecture (`plan-docs/`), and study curriculum (`study-lm/`).
- Verified local environment (Git 2.45, Python 3.14, Node 24, Ollama 0.40).
- Offline keyword retrieval and inference lab (`labs/chat.py`) with initial unit tests (`tests/test_chat.py`).
