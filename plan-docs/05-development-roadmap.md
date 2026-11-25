# 05 — Comprehensive Development Roadmap

## Phase 0: Environment & Foundation Setup
**Goal:** Verify local hardware/tooling, establish Git repository, configure persistent agent instructions, and bootstrap project tracking.
- [x] Task 0.1: Verify local software (Git 2.45, Python 3.14, Node 24, npm 11, Ollama 0.40, PowerShell 5.1).
- [x] Task 0.2: Verify Ollama download of `qwen3:0.6b` and inspect reported parameters (751.63M, Q4_K_M).
- [x] Task 0.3: Verify Cloudflare CLI OAuth authentication (`wrangler whoami`).
- [x] Task 0.4: Verify GitHub remote repository state (`ayushcmd/AyushLM`).
- [x] Task 0.5: Create comprehensive `.gitignore` preventing all secret/private data leaks.
- [x] Task 0.6: Create root `AGENTS.md` and workspace rules for AI contributors.
- [x] Task 0.7: Establish `plan-docs/` living architecture and `study-lm/` curriculum.
- [x] Task 0.8: Create initial foundation commit directly on `main` and push to remote.
- [ ] Task 0.9: Branch `feat/local-inference` for Phase 1 work.

---

## Phase 1: Local LLM Foundation & Runtime Tuning
**Goal:** Configure custom `ayushlm-v1` Modelfile, establish runtime-level thinking controls, benchmark latency and token efficiency.
- [ ] Task 1.1: Study LLM fundamentals, tokenization, and temperature mathematics.
- [ ] Task 1.2: Create and build custom `models/Modelfile` for `ayushlm-v1` with Ollama.
- [ ] Task 1.3: Experimentally verify Ollama runtime thinking control (`think: false`).
- [ ] Task 1.4: Refine Python inference experiment (`labs/chat.py`) to measure latency and token throughput.
- [ ] Task 1.5: Build baseline evaluation prompt set (30 test queries: factual, unknown, Hindi/Hinglish, adversarial).

---

## Phase 2: Personal Knowledge Engine & RAG
**Goal:** Implement structured knowledge records, scoped retrieval, D1 SQLite migrations, and anti-hallucination guardrails.
- [ ] Task 2.1: Design and finalize relational schema for personal knowledge.
- [ ] Task 2.2: Implement keyword and token-set retrieval algorithm with ranking.
- [ ] Task 2.3: Build prompt context constructor with token budget limits.
- [ ] Task 2.4: Test public vs private record isolation (guarantee 0% private retrieval in public scopes).
- [ ] Task 2.5: Test fallback responses on unknown personal facts.
- [ ] Task 2.6: Create initial Cloudflare D1 SQL migration scripts.

---

## Phase 3: Centralized API Gateway (Hono & Cloudflare Workers)
**Goal:** Implement serverless API gateway providing OpenAI-compatible endpoints and secure API key management.
- [ ] Task 3.1: Initialize TypeScript Hono worker in `apps/gateway`.
- [ ] Task 3.2: Configure local Wrangler development with local D1 SQLite emulation.
- [ ] Task 3.3: Implement Web Crypto SHA-256 API key hashing and verification middleware.
- [ ] Task 3.4: Implement rate limiting and usage counters per API key.
- [ ] Task 3.5: Implement OpenAI-compatible `/v1/chat/completions` endpoint.
- [ ] Task 3.6: Implement Provider abstraction connecting to local Ollama.
- [ ] Task 3.7: Write automated Vitest integration tests for gateway routes.

---

## Phase 4: Frontend Application (React, Vite & Tailwind) (Completed)
**Goal:** Build clean personal chat interface, private knowledge dashboard, and API key management UI.
- [x] Task 4.1: Scaffold React 19 + TypeScript + Vite + Tailwind in `apps/web`.
- [x] Task 4.2: Build ChatGPT-inspired personal chat UI with Markdown and code rendering.
- [x] Task 4.3: Implement admin authentication for owner dashboard access.
- [x] Task 4.4: Build knowledge management interface (add, edit, delete, search, visibility toggle).
- [x] Task 4.5: Build API key management UI (generate, copy secret once, revoke, inspect usage).
- [x] Task 4.6: Verify end-to-end integration between web UI and local gateway.

---

## Phase 5: Evaluation, Guardrails & Optimization (Completed)
**Goal:** Rigorously evaluate system accuracy, benchmark cold/warm latency, and harden security.
- [x] Task 5.1: Execute 30+ baseline evaluation tests and document scores (`Suite A 21/30` preserved + `Suite B 60/60`, `Suite C 16/16`).
- [x] Task 5.2: Test adversarial prompt injection and jailbreak attempts (`Suite E 7/7` + security hardening tests).
- [x] Task 5.3: Test bilingual queries (English, Hindi, Hinglish) (`Suite D 24/24`).
- [x] Task 5.4: Profile memory consumption and token generation rates on 8 GB RAM (`783 MB` active, `31.89–34.27 tok/s`, `T=0.2` sweep).
- [x] Task 5.5: Document limitations and establish regression test suite (`ADR-012..017`, Reports `19–24`, `64/64` automated tests + live Chromium E2E).
- [x] Task 5B (Refinement): Intelligent Multi-Model Routing (`auto`/`prefer_qwen`/`prefer_groq`/`local_only`), Groq `gpt-oss-20b/120b` adapter, fail-closed external privacy gate, atomic D1 quota counters, dynamic D1 project inventory (`13` flagship + `25` additional), natural dialogue/humor/uncertainty, and Owner Studio inference controls (`ADR-018..022`, Reports `25–33`, `76/76` unit tests + `18/18` Phase 5B live evals).

---

## Phase 6: Cloud Deployment & Scale-to-Zero Inference
**Goal:** Deploy containerized llama.cpp on Google Cloud Run and host gateway/frontend on Cloudflare.
- [ ] Task 6.1: Containerize llama.cpp with quantized GGUF model in Dockerfile.
- [ ] Task 6.2: Configure Google Cloud Run service with scale-to-zero (0 to 1 instance).
- [ ] Task 6.3: Configure authenticated service-to-service communication between Cloudflare and Cloud Run.
- [ ] Task 6.4: Apply D1 production migrations and deploy Hono Worker.
- [ ] Task 6.5: Deploy React frontend to Cloudflare Pages.
- [ ] Task 6.6: Verify cloud inference with local workstation offline.

---

## Phase 7: Production Release & External Integration
**Goal:** Integrate Ayush's portfolio website, issue application keys, conduct final security audit, and tag v1.0.0.
- [ ] Task 7.1: Integrate portfolio chat widget with public scoped API key.
- [ ] Task 7.2: Verify complete public/private security isolation in production.
- [ ] Task 7.3: Review cloud resource usage and verify zero-cost budget bounds.
- [ ] Task 7.4: Complete release checklist and update documentation.
- [ ] Task 7.5: Tag git release `v1.0.0` and publish release notes.
