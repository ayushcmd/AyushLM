# AyushLM V1.0

> **Centralized Personal Language Intelligence Platform**  
> *Owner & Author:* **Ayush Raj** (`ayushcmd`) &bull; *Contact:* `ayush_24a12res897@iitp.ac.in`  
> *Live Web App:* **https://ayushlm.pages.dev** &bull; *Model Identifier:* `ayushlm-v1` (`Groq GPT-OSS 20B / 120B`)  
> *License:* Apache License 2.0  

[![Repository](https://img.shields.io/badge/GitHub-ayushcmd%2FAyushLM-blue?logo=github)](https://github.com/ayushcmd/AyushLM.git)
[![Status](https://img.shields.io/badge/Phase_6-Production_Live-success)]()
[![Model](https://img.shields.io/badge/Inference-Groq_GPT--OSS_20B%2F120B-purple)]()
[![Backend](https://img.shields.io/badge/Gateway-Hono_%2F_Cloudflare_Workers-orange)]()
[![Storage](https://img.shields.io/badge/Database-Cloudflare_D1-yellow)]()

---

## 1. What is AyushLM?

AyushLM is a centralized, free-tier personal language intelligence platform designed to serve as a conversational AI interface about Ayush Raj (`https://ayushlm.pages.dev`). It powers public personal chat, Studio administration, portfolio integrations, and external applications via an OpenAI-compatible developer API (`https://ayushlm-api.ayushcmd08.workers.dev`) with cryptographically hashed, scoped API keys.

AyushLM is **not** a foundation model trained from scratch. It is a customized, production-oriented personal intelligence system combining:
1. **Active V1.0 Inference Engine:** Groq Cloud (`openai/gpt-oss-20b` default; `openai/gpt-oss-120b` selective reasoning) paired with deterministic fast-paths (*with historical Phase 1–5 Qwen3 0.6B research/benchmarks preserved*).
2. **Retrieval-Augmented Generation (RAG):** Grounded facts retrieved from Cloudflare D1 (`ayushlm-production`: `4` sources, `99` public records, `699` tags, `1,160` multilingual aliases).
3. **Strict Privacy Isolation:** Scoped SQL authorization guarantees private knowledge records never leak to public callers or external providers (when private synthesis is queried without a local runtime, AyushLM returns direct D1 summaries with a Privacy Boundary Notice).
4. **Cloudflare Edge Stack:** Cloudflare Pages SPA + same-origin `/api/*` Service Binding (`AYUSHLM_API`) -> Hono Worker (`ayushlm-api`) + Cloudflare D1 Free Tier.

---

## 2. Parallel Development Tracks

This repository operates on three synchronized tracks:
- **`plan-docs/`**: System architecture, database modeling, API specifications, ADRs, security strategy, and live progress tracking (`PROGRESS.md` & `SESSION-HANDOFF.md`).
- **`study-lm/`**: Comprehensive conceptual chapters, mathematical derivations (logits, softmax, embeddings), glossary, labs, and interview questions.
- **Application Code & Labs**: Source code across `apps/gateway`, `apps/web`, `labs/`, `services/`, and automated test suites.

---

## 3. Architecture Overview

```text
Personal Chat / Portfolio Website / External Applications
                         |
                  HTTPS Requests
                         |
              Cloudflare Workers (Hono)
                 Central API Gateway
                         |
         Authentication & Scoped Authorization
                         |
                 Rate Limiting & Quotas
                         |
             Knowledge Retrieval & Context
                         |
                   Cloudflare D1 (SQL)
                         |
                 Prompt Construction
                         |
             Inference Provider Abstraction
                         |
         +---------------+---------------+
         |                               |
   Local Development               Cloud Production
       Ollama                         llama.cpp
    Qwen3 0.6B                     Google Cloud Run
 (127.0.0.1:11434)                 (Scale-to-Zero)
         |                               |
         +---------------+---------------+
                         |
                 Generated Response
```

---

## 4. Quickstart Guide (Local Development)

### Prerequisites
- Windows 10/11 x64, macOS, or Linux
- [Git](https://git-scm.com/) (>= 2.45)
- [Python 3.11+](https://www.python.org/)
- [Node.js 22+](https://nodejs.org/) & npm
- [Ollama](https://ollama.com/) (>= 0.40)

### 1. Verify Installed Environment
```powershell
git --version
python --version
ollama --version
```

### 2. Verify Ollama & Pull Base Model
```powershell
ollama pull qwen3:0.6b
ollama show qwen3:0.6b
```

### 3. Create Custom Model & Run
```powershell
ollama create ayushlm-v1 -f models/Modelfile
ollama run ayushlm-v1
```

### 4. Run Automated Tests
```powershell
python -m unittest discover -s tests -v
```

### 5. Configure Optional Remote Multi-Provider Inference (Phase 5B)
Add non-committed local secrets inside `apps/gateway/.dev.vars` (never committed to Git):
```env
GROQ_API_KEY=your_groq_api_key_here
GROQ_ALLOW_PRIVATE_DATA=false
GROQ_ALLOW_PUBLIC_KNOWLEDGE=false
```
Run `npm run dev --workspace=apps/gateway` and `npm run dev --workspace=apps/web`, or test Vitest / Python suites cleanly via `npm test`.

### 6. Run the Local Terminal Chat / RAG Lab
```powershell
# Public query using example knowledge
python -m labs.chat --question "What projects is AyushLM about?"

# Private query (local owner experiment only)
Copy-Item data/knowledge.example.json data/knowledge.local.json
python -m labs.chat --knowledge data/knowledge.local.json --question "What is Ayush Raj's daily routine?" --scope private
```

---

## 5. Security & Data Protection Principles

1. **Default to Private:** All personal knowledge records are private unless explicitly classified as public.
2. **Never Commit Secrets:** `.env`, `.dev.vars`, private knowledge files (`data/knowledge.local.json`), local databases, and model weights are strictly gitignored.
3. **Scoped Keys:** Separate access scopes for public portfolio queries versus authenticated owner administrative operations.
4. **No Direct Localhost Exposure:** Ollama is bound to `127.0.0.1:11434` for local dev; remote production inference runs on authenticated Cloud Run.

---

## 6. Repository Structure

```text
AyushLM/
├── .agents/              # Workspace rules for AI assistants & agents
├── .github/              # GitHub Actions workflows & CI/CD
├── apps/
│   ├── gateway/          # Hono.js Cloudflare Worker API gateway
│   └── web/              # React + Vite + Tailwind CSS frontend
├── data/
│   ├── knowledge.example.json # Safe public schema example
│   └── README.md
├── labs/                 # Python inference and retrieval experiments
│   ├── chat.py           # Standard-library RAG & inference lab
│   └── __init__.py
├── models/
│   └── Modelfile         # Ollama model definition for ayushlm-v1
├── plan-docs/            # Architecture, roadmap, ADRs, tracking
├── services/             # Containerized llama.cpp inference service
├── study-lm/             # Complete AI engineering study curriculum
├── tests/                # Automated test suites
├── .env.example          # Environment variable template
├── .gitignore            # Comprehensive leak-prevention rules
├── AGENTS.md             # Persistent agent protocol & rules
├── CHANGELOG.md          # Version changelog
└── README.md             # This document
```

---

## 7. Roadmap & Status

| Phase | Milestone | Status | Key Deliverable |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Environment & Foundation | **COMPLETED** | Verified tooling, repo scaffolding, plan-docs & study-lm |
| **Phase 1** | Local LLM Foundation | **COMPLETED** | Ollama integration, Modelfile, `think: false`, baseline eval |
| **Phase 2** | Knowledge Engine & RAG | **COMPLETED** | D1 database migrations, scoped retrieval, hybrid sync (`99` records) |
| **Phase 3** | Central API Gateway | **COMPLETED** | Hono Worker, OpenAI-compatible completions, API keys, rate limiting |
| **Phase 4** | Web Application | **COMPLETED** | React 19 Graphite Glass chat UI, IndexedDB, AyushLM Studio |
| **Phase 5** | Hybrid Engine, Guardrails & Evaluation | **COMPLETED** | Routes A–F, streaming guardrails, CSRF/PBKDF2 hardening, Suites A–F |
| **Phase 5B** | Multi-Provider Routing & Groq GPT-OSS | **COMPLETED** | `ProviderRegistry`, Groq adapter, fail-closed privacy, 38-repo D1 inventory, Studio inference controls |
| **Phase 6** | Cloud Deployment | *Next Up* | llama.cpp Docker container on Cloud Run, remote D1 & Pages deploy |
| **Phase 7** | Production Release | *Pending* | Portfolio integration, final security audit, `v1.0.0` release |

For detailed progress and the active work item, consult [plan-docs/PROGRESS.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/PROGRESS.md) and [plan-docs/SESSION-HANDOFF.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/SESSION-HANDOFF.md).
