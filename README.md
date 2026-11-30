# AyushLM

<p align="center">
  <img src="asset/public/branding/ayushlm_logo.png" alt="AyushLM Logo" width="128" />
</p>

> **Centralized Personal Language Intelligence Platform**  
> *Owner & Author:* **Ayush Raj** (`ayushcmd`) &bull; *Contact:* `ayush_24a12res897@iitp.ac.in`  
> *Production Website:* **[https://ayushlm.pages.dev](https://ayushlm.pages.dev)** &bull; *Owner Studio:* **[https://ayushlm.pages.dev/studio](https://ayushlm.pages.dev/studio)**  
> *Centralized API Gateway:* `https://ayushlm-api.ayushcmd08.workers.dev` &bull; *Same-Origin API:* `https://ayushlm.pages.dev/api`  
> *Model Identifier:* `ayushlm-v1` (`Groq GPT-OSS 20B / 120B`) &bull; *License:* Apache License 2.0  

[![Repository](https://img.shields.io/badge/GitHub-ayushcmd%2FAyushLM-blue?logo=github)](https://github.com/ayushcmd/AyushLM.git)
[![Status](https://img.shields.io/badge/Phase_7-Official_V1.0_Release_Candidate-success)]()
[![Model](https://img.shields.io/badge/Inference-Groq_GPT--OSS_20B%2F120B-purple)]()
[![Backend](https://img.shields.io/badge/Gateway-Hono_%2F_Cloudflare_Workers-orange)]()
[![Storage](https://img.shields.io/badge/Database-Cloudflare_D1-yellow)]()
[![Cost](https://img.shields.io/badge/Operating_Cost-$0.00%2Fmonth_Free_Tier-brightgreen)]()

---

## Current release and V2 development

The stable release is [v1.5.0 — Blue Glass Experience](https://github.com/ayushcmd/AyushLM/releases/tag/v1.5.0), published on 2026-11-28. Historical records below describe the foundation.

V2 has three owner-approved phases. Phase 1 completes unified text inference with Groq primary and verified Gemini 3.1 Flash-Lite for eligible general conversation and automatic fallback. OpenRouter activation is deferred; its adapter is retained. Optional collaboration is implemented and disabled by default after evaluation showed increased latency without measurable quality improvement. Phase 2 covers separately authorized Live Voice. Phase 3 covers combined verification, controlled deployment and release.

Phase 1 extends the existing registry, privacy gate, quota ledger, fallback executor and Studio. New services default to disabled and their knowledge permissions are locked off. Phase 1 is complete within this approved scope and awaits owner merge approval in PR #21; production remains unchanged. See [acceptance report](plan-docs/v2-phase1-acceptance-report.md), [routing design](plan-docs/27-intelligent-routing-and-fallback-design.md), [provider approval proposal](plan-docs/v2-provider-approval-proposal.md) and [.env.example](.env.example).

## 1. What is AyushLM?

AyushLM is a centralized, privacy-first personal language intelligence platform engineered from first principles by Ayush Raj. It serves as an intelligent conversational interface with verified knowledge about Ayush Raj's education at IIT Patna, technical projects, engineering skills, and background, while simultaneously delivering general-purpose technical and conversational reasoning.

AyushLM powers:
1. **Public Conversational Web App:** Hosted on Cloudflare Pages at [https://ayushlm.pages.dev](https://ayushlm.pages.dev) with dark/light theme support, suggested query chips, and real-time SSE streaming.
2. **Owner Administration Studio:** Hosted at [https://ayushlm.pages.dev/studio](https://ayushlm.pages.dev/studio) with PBKDF2 edge authentication, D1 dataset synchronizer, API key lifecycle manager, inference playground, and developer telemetry.
3. **Embeddable Conversational Widget:** A zero-dependency `< 15 kB` vanilla JavaScript component (`integrations/widget/ayushlm-widget.js`) embeddable into any personal portfolio or external website with two lines of HTML.
4. **OpenAI-Compatible Developer API:** Edge-hosted API gateway at `https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions` conforming to OpenAPI 3.1.0 specifications for programmatic machine access.

---

## 2. Production Architecture

```text
  [Personal Portfolio / External Sites]        [Public Visitors / Mobile Browsers]
                    │                                          │
                    │ (ayushlm-widget.js / SDK)                │ (React 19 Graphite UI)
                    ▼                                          ▼
     ┌────────────────────────────────────────────────────────────────────────┐
     │ Cloudflare Pages Edge (ayushlm.pages.dev)                              │
     │ ├── Static Assets (101.28 kB gzip SPA)                                │
     │ └── Edge Functions Proxy (/api/* via Service Binding AYUSHLM_API)     │
     └───────────────────────────────────┬────────────────────────────────────┘
                                         │
                                         ▼ (Zero-Egress Edge RPC)
     ┌────────────────────────────────────────────────────────────────────────┐
     │ Cloudflare Workers Centralized API Gateway (ayushlm-api)               │
     │ ├── Edge Security: CSRF (X-Forwarded-Host), PBKDF2 (100k iters), Auth │
     │ ├── Sliding-Window Edge Rate Limiting: 20 req/min (IP), 60 (Key), 120  │
     │ └── Hybrid Intent Router (Routes A–F): Deterministic Fast-Paths vs LLM │
     └─────────────┬────────────────────────────────────────────┬─────────────┘
                   │                                            │
                   ▼                                            ▼
     ┌──────────────────────────────┐             ┌───────────────────────────┐
     │ Cloudflare D1 Relational DB  │             │ Groq Cloud Free Tier      │
     │ (ayushlm-production)         │             │ ├── openai/gpt-oss-20b    │
     │ ├── 99 Verified Records      │             │ └── openai/gpt-oss-120b   │
     │ ├── 699 Indexed Tags         │             │ (Approved Public Excerpts │
     │ └── 1,160 Multilingual Alias │             │  & General Reasoning)     │
     └──────────────────────────────┘             └───────────────────────────┘
```

---

## 3. Core Architectural Highlights

- **100% Free-Tier Operation ($0.00 / month):** Engineered entirely on free-tier infrastructure (Cloudflare Workers, Cloudflare Pages, Cloudflare D1, and Groq Cloud Free Tier). Zero Google Cloud, Docker, or GPU costs.
- **Fail-Closed Privacy Boundaries:** Private knowledge records (`visibility = 'private'`) are isolated at the database level and structurally forbidden from reaching external generative AI providers.
- **Sub-25ms Deterministic Fast-Paths:** Greetings, identity questions, and direct factual lookups bypass LLM inference completely, returning direct verified facts in $< 25\text{ ms}$ with $0$ token consumption.
- **Dynamic 38-Repository Tracking:** In-memory catalog analysis scans all 38 repositories, tracking mentioned projects across dialogue turns to prevent repetition on `"what about other projects"` queries.
- **Bilingual Hindi & Hinglish Fluency:** NFKC normalization, phonetic transliteration, and Devanagari script awareness.

---

## 4. Multi-Site Integration: Embed the AyushLM Widget

Any website (such as Ayush Raj's portfolio, blog, or resume site) can embed the AyushLM conversational assistant using the zero-dependency widget:

```html
<!-- Secure Widget Integration via Application Backend Proxy -->
<!-- 1. Include the lightweight, zero-dependency widget script -->
<script src="https://ayushlm.pages.dev/widget/ayushlm-widget.js" defer></script>

<!-- 2. Initialize the widget pointing to your server-side proxy route (/api/chat) -->
<script>
  document.addEventListener('DOMContentLoaded', () => {
    AyushLMWidget.init({
      endpoint: '/api/chat', // Your server-side proxy endpoint
      title: 'AyushLM Assistant',
      theme: 'dark'
    });
  });
</script>
```

> [!IMPORTANT]
> **Server-Side Credential Policy:** Permanent Developer API keys (`aylm_*`) must **NEVER** be placed in client-side HTML or browser JavaScript (`data-api-key` is strictly prohibited). External websites communicate through a lightweight server-side proxy (e.g. Next.js API route, Express backend, or Cloudflare Worker) that injects `AYUSHLM_API_KEY` from server environment secrets.

For server-side proxy implementations, reference templates are provided in `integrations/`:
- **Node.js / Express Proxy:** `integrations/examples/nodejs/server-proxy.ts` (with built-in abuse rate limiting & validation)
- **Cloudflare Worker Serverless Forwarder:** `integrations/examples/serverless-proxy/worker.ts` (for static Jamstack sites)
- **Python Client:** `integrations/examples/python/client.py`
- **OpenAPI 3.1.0 Contract:** `docs/developers/openapi.yaml`
- **Developer Guide:** `docs/developers/README.md`

---

## 5. Repository Structure

```text
AyushLM/
├── .agents/              # Workspace rules for AI coding assistants
├── .github/workflows/    # CI/CD pipelines (ci.yml, deploy.yml)
├── apps/
│   ├── gateway/          # Hono.js Cloudflare Worker API gateway (54 Vitest tests)
│   └── web/              # React 19 + Vite frontend & Studio UI (15 Vitest tests)
│       └── functions/    # Cloudflare Pages Functions edge proxy (/api/[[path]].ts)
├── ayush_datasets/       # Approved Markdown knowledge sources (gitignored)
├── data/                 # Public evaluation schemas and fixtures
├── docs/developers/      # OpenAPI 3.1.0 contract & Developer Integration Guide
├── integrations/         # Multi-site embeddable widget, demo, and client examples
│   ├── widget/           # Vanilla JS zero-dependency widget (ayushlm-widget.js)
│   └── examples/         # Node.js, Python, and Serverless proxy examples
├── labs/                 # Benchmarks, evaluators, and empirical evaluation suites
├── models/               # Historical Ollama Modelfile for ayushlm-v1
├── plan-docs/            # Architecture Decision Records (ADRs), reports 01–50, tracking
├── scripts/              # Secure masked password setup CLI & automation
├── study-lm/             # Complete AI engineering study curriculum (Chapters 00–36)
└── tests/                # Python evaluation unit test suites (15 tests)
```

---

## 6. Local Development & Verification

### Prerequisites
- Node.js 22+ (verified on Node 24) & npm 11+
- Python 3.11+ (verified on Python 3.14)
- Git 2.45+

### Run Automated Tests
```powershell
# Run Gateway Vitest Suite (54 tests)
npm test --workspace=apps/gateway

# Run Web Vitest Suite (15 tests)
npm test --workspace=apps/web

# Run Python Unit Tests (15 tests)
python -m unittest discover -s tests -v

# Total: 84 / 84 tests passing (100%)
```

### Build Web Application
```powershell
npm run build --workspace=apps/web
```

---

## 7. Project Lifecycle Status

| Phase | Description | Status | Verification Summary |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Environment & Foundation | **COMPLETED** | Verified local tooling, repo initialization, living architecture |
| **Phase 1** | Local LLM Foundation | **COMPLETED** | Custom Modelfile, `think: false` tuning, baseline evaluation |
| **Phase 2** | Knowledge Engine & D1 RAG | **COMPLETED** | D1 schema migrations, hybrid sync engine, 99 records |
| **Phase 3** | Central API Gateway | **COMPLETED** | Hono Worker, OpenAI-compatible completions, API keys, rate limits |
| **Phase 4** | Web Application & Studio | **COMPLETED** | React 19 Graphite UI, IndexedDB persistence, AyushLM Studio |
| **Phase 5** | Hybrid Intelligence & Guardrails | **COMPLETED** | Routes A–F, streaming sanitizers, multi-provider Groq routing |
| **Phase 6** | Cloud Production & Free-Tier Deployment | **COMPLETED** | Deployed `ayushlm-api` Worker, Pages, D1, zero operating cost |
| **Phase 7** | Multi-Site Integration, CI/CD & V1.0 Release | **RELEASE CANDIDATE** | Widget, OpenAPI 3.1, CI/CD, 84/84 tests passed |

---

## 8. License & Authorship

- **Author & Architect:** Ayush Raj (`ayushcmd`)
- **Institution:** Indian Institute of Technology Patna (IIT Patna), B.S. in Computer Science & Data Analytics
- **License:** Apache License 2.0 &bull; Copyright &copy; 2026 Ayush Raj. All rights reserved.
