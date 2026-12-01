<p align="center">
  <img src="asset/public/branding/ayushlm_logo.png" alt="AyushLM Blue Glass Logo" width="120" />
</p>

<h1 align="center">AyushLM</h1>

<p align="center">
  <strong>Centralized Personal Language Intelligence Platform</strong><br />
  <em>One identity. Unified intelligence. Verified knowledge. Natural conversations.</em>
</p>

<p align="center">
  <a href="https://github.com/ayushcmd/AyushLM/actions/workflows/ci.yml"><img src="https://github.com/ayushcmd/AyushLM/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-39658A.svg" alt="License: Apache-2.0" /></a>
  <img src="https://img.shields.io/badge/Cloudflare-Workers_%7C_Pages_%7C_D1-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare" />
  <img src="https://img.shields.io/badge/Frontend-React_19_%2B_TypeScript-61DAFB?logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Voice-Gemini_3.8_Live-4285F4?logo=google&logoColor=white" alt="Gemini 3.8 Live" />
</p>

<p align="center">
  <a href="https://ayushlm.pages.dev"><strong>Live Application</strong></a> &bull;
  <a href="docs/developers/README.md"><strong>Developer API</strong></a> &bull;
  <a href="PRIVACY.md"><strong>Privacy Policy</strong></a> &bull;
  <a href="https://github.com/ayushcmd/AyushLM/releases"><strong>Releases</strong></a>
</p>

> **Release Status:** Current published GitHub release is **[v1.5.0 — Blue Glass Experience](https://github.com/ayushcmd/AyushLM/releases/tag/v1.5.0)** (`2026-11-28`). **V2.0 (`v2.0.0` — Unified Intelligence & Live Voice)** is **deployed and verified in production** (`fe2dfb0`) and awaits owner device/Studio acceptance and manual GitHub release publication ([Issue #10](https://github.com/ayushcmd/AyushLM/issues/10)).

---

## Table of Contents

- [1. What is AyushLM?](#1-what-is-ayushlm)
- [2. Why AyushLM Was Built](#2-why-ayushlm-was-built)
- [3. Live Application & Links](#3-live-application--links)
- [4. What's New in V2.0](#4-whats-new-in-v20)
- [5. Complete Feature Overview](#5-complete-feature-overview)
- [6. Application Previews](#6-application-previews)
- [7. How AyushLM Works & System Architecture](#7-how-ayushlm-works--system-architecture)
- [8. Unified Intelligence Engine & Foundation Models](#8-unified-intelligence-engine--foundation-models)
- [9. Verified Personal Knowledge & Deterministic Retrieval](#9-verified-personal-knowledge--deterministic-retrieval)
- [10. AyushLM Live Real-Time Voice](#10-ayushlm-live-real-time-voice)
- [11. Blue Glass UI & Owner Studio](#11-blue-glass-ui--owner-studio)
- [12. Privacy & Security](#12-privacy--security)
- [13. Developer API & Portfolio Integration](#13-developer-api--portfolio-integration)
- [14. Technology Stack & Repository Structure](#14-technology-stack--repository-structure)
- [15. Local Development, Testing & Benchmarks](#15-local-development-testing--benchmarks)
- [16. Deployment, Free-Tier Model & Limitations](#16-deployment-free-tier-model--limitations)
- [17. Roadmap, Community, License & Author](#17-roadmap-community-license--author)

---

## 1. What is AyushLM?

**AyushLM** is a centralized, privacy-first personal language intelligence platform engineered by **Ayush Raj (`ayushcmd`)**. Rather than training a custom foundation model from scratch, AyushLM combines:

- A **verified personal knowledge engine** backed by Cloudflare D1 (99 structured records, 699 indexed tags, 1,160 multilingual aliases),
- A **deterministic neuro-symbolic intent router** (`< 25 ms` fast-paths for identity, education, skills, projects, and abstention),
- A **unified multi-provider inference orchestrator** (Groq primary + verified Gemini text fallback), and
- **AyushLM Live**, a native real-time bidirectional voice interface powered by `gemini-3.8-live`.

---

## 2. Why AyushLM Was Built

Visitors, recruiters, and collaborators frequently ask questions across portfolios, GitHub, and resumes. General-purpose chatbots hallucinate personal facts, while static resumes lack interactive depth. AyushLM solves both problems with **one canonical identity (`ayushlm-v1`)**, strict SQL-level public/private boundaries, and a `$0.00/month` free-tier edge architecture.

---

## 3. Live Application & Links

| Surface | URL | Purpose |
| :--- | :--- | :--- |
| **Public Web App** | [https://ayushlm.pages.dev](https://ayushlm.pages.dev) | Public chat & Blue Glass experience |
| **Embedded Mode** | [https://ayushlm.pages.dev/embed](https://ayushlm.pages.dev/embed) | Public-only iframe chat & Live Voice (`/embed`) |
| **Owner Studio** | [https://ayushlm.pages.dev/studio](https://ayushlm.pages.dev/studio) | PBKDF2-protected admin control plane |
| **Central API Gateway** | `https://ayushlm-api.ayushcmd08.workers.dev` | OpenAI-compatible Hono Worker |
| **Same-Origin Proxy** | `https://ayushlm.pages.dev/api` | Cloudflare Pages Service Binding (`AYUSHLM_API`) |
| **OpenAPI 3.1.0 Contract** | [docs/developers/openapi.yaml](docs/developers/openapi.yaml) | Machine-readable API specification |

---

## 4. What's New in V2.0

- **Phase 1 — Unified Intelligence Engine:** Added verified `gemini-3.1-flash-lite` general-conversation fallback, D1 atomic quota accounting (`provider_usage_counters`), and Studio provider diagnostics. (Optional collaboration is implemented and disabled by default; OpenRouter activation is deferred.)
- **Phase 2 — AyushLM Live Voice:** Native real-time voice conversation via `gemini-3.8-live` over server-mediated WebSockets (`/v1/voice/ws`), `lookup_public_knowledge` D1 tool, shared D1 concurrency leases (`global=1`, `visitor=1`), ongoing token/audio budgets (`45,000` effective TPM / `90,000` effective TPD), `30s` RMS speech inactivity detection, and a reactive Blue Glass orb UI.
- **Phase 3 — Public-Readiness & Release Engineering:** Official Apache-2.0 licensing (`LICENSE`, `NOTICE`, `BRANDING.md`, `THIRD_PARTY_NOTICES.md`), community health templates, `PRIVACY.md`, `SECURITY.md`, and complete V2.0 verification.

---

## 5. Complete Feature Overview

- **Text & Knowledge:** Hybrid Routes A–F, sub-25ms deterministic answers, 38-repository non-repeating project tracker, English/Hindi/Hinglish fluency, and SSE streaming with `AbortController` cancellation.
- **Real-Time Voice:** Native 16kHz PCM input / 24kHz PCM output, barge-in interruption clearing, mute/unmute, ephemeral captions toggle, and zero persistent audio/transcript storage.
- **Blue Glass & Pearl Glass UI:** Dark/light themes, Canvas 2D ambient stardust particles (`prefers-reduced-motion` aware), and browser-local IndexedDB persistence (`ayushlm_chat_v1`).
- **Owner Studio:** 9 management views (Overview, Knowledge CRUD, Datasets Sync, API Keys, Playground, Analytics, Evaluations, System & Voice Diagnostics, Settings).

---

## 6. Application Previews

> *Note: Application previews below (`asset/public/previews/v2.0/`) include live production captures from `https://ayushlm.pages.dev` (dark/light welcome, active conversation, Live Voice consent/listening, and Chromium-emulated `390×844` mobile views) plus sanitized Studio/speaking demonstration views.*

| Blue Glass Welcome (with Live Voice Entry) | Pearl Glass Light Welcome |
| :---: | :---: |
| ![Blue Glass Welcome](asset/public/previews/v2.0/chat-dark.webp) | ![Pearl Glass Welcome](asset/public/previews/v2.0/chat-light.webp) |

| AyushLM Live — Consent & Idle Orb | AyushLM Live — Speaking & Captions |
| :---: | :---: |
| ![Live Voice Idle](asset/public/previews/v2.0/live-voice-idle.webp) | ![Live Voice Speaking](asset/public/previews/v2.0/live-voice-speaking.webp) |

| Mobile Text UI (`390×844`) | Mobile Live Voice (`390×844`) |
| :---: | :---: |
| ![Mobile Chat](asset/public/previews/v2.0/mobile-chat.webp) | ![Mobile Voice](asset/public/previews/v2.0/mobile-voice.webp) |

| Owner Studio Overview | Studio Multi-Provider & Voice Diagnostics |
| :---: | :---: |
| ![Studio Overview](asset/public/previews/v2.0/studio-overview.webp) | ![Studio Voice Diagnostics](asset/public/previews/v2.0/studio-voice.webp) |

---

## 7. How AyushLM Works & System Architecture

### Overall System Architecture

```mermaid
flowchart TB
  Visitor["Public Visitor / Mobile Browser (React 19 Blue Glass UI)"]
  External["External Website / Portfolio (Server-Side Proxy)"]
  Pages["Cloudflare Pages Edge (ayushlm.pages.dev)"]
  Proxy["Pages Functions Proxy (/api/* via AYUSHLM_API)"]
  Gateway["Cloudflare Workers API Gateway (Hono)"]
  Auth["Auth, CSRF, Rate Limit & Privacy Gates"]
  D1["Cloudflare D1 (Knowledge, Quotas, Shared Leases)"]
  Orch["Unified Intelligence & Voice Orchestrator"]
  Groq["Groq Cloud (GPT-OSS 20B / 120B)"]
  GemText["Gemini 3.1 Flash-Lite (General Fallback)"]
  GemLive["Gemini 3.8 Live (Native Audio WSS)"]
  Studio["Owner Studio (/studio)"]

  Visitor --> Pages --> Proxy --> Gateway
  External -->|"Bearer aylm_*"| Gateway
  Visitor --> Studio --> Proxy
  Gateway --> Auth --> Orch
  Orch --> D1
  Orch --> Groq
  Orch --> GemText
  Orch --> GemLive
```

### Text Inference Flow

```mermaid
flowchart LR
  Req["Incoming Chat Request"] --> Intent["Intent & Privacy Classifier"]
  Intent -->|"Fast-Path / Unknown Personal"| Det["Deterministic D1 Answer / Abstention (<25ms)"]
  Intent -->|"Public Knowledge RAG"| D1["D1 Public Retrieval (visibility='public')"]
  Intent -->|"General Conversation"| Select["Provider Selection (prefer_groq)"]
  D1 --> Groq["Groq Primary (20B / 120B)"]
  Select --> Groq
  Groq -->|"Eligible Pre-Stream Fallback"| Gem["Gemini 3.1 Flash-Lite"]
  Groq --> SSE["OpenAI-Compatible SSE Stream"]
  Gem --> SSE
```

*(Optional multi-model collaboration is implemented behind `INFERENCE_COLLABORATION=false`; OpenRouter remains deferred and disabled.)*

### Live Voice Flow

```mermaid
flowchart LR
  Mic["Browser Mic (AudioWorklet 16kHz PCM)"] -->|"WSS /v1/voice/ws"| Lease["Shared D1 Leases & Quota Gate"]
  Lease --> Relay["Server-Mediated Gateway Relay"]
  Relay <-->|"BidiGenerateContent"| Live["Gemini 3.8 Live"]
  Live -->|"toolCall: lookup_public_knowledge"| Tool["Public-Only D1 Retrieval"]
  Tool -->|"toolResponse"| Live
  Live -->|"24kHz PCM + Interrupted"| Speaker["Browser Audio Queue & Orb"]
```

### Secure External Integration

```mermaid
flowchart LR
  Site["Portfolio / External Site Browser"] -->|"Same-Origin /api/chat"| HostProxy["Host Server-Side Proxy"]
  HostProxy -->|"Authorization: Bearer aylm_live_..."| GW["AyushLM Gateway (/v1/chat/completions)"]
  GW -->|"visibility = 'public'"| D1["Cloudflare D1 Public Knowledge"]
```

---

## 8. Unified Intelligence Engine & Foundation Models

| Role | Provider & Exact Model | Scope & Status |
| :--- | :--- | :--- |
| **Primary Text** | Groq (`openai/gpt-oss-20b`, `openai/gpt-oss-120b`) | Active: General reasoning & authorized public knowledge synthesis |
| **Text Fallback** | Google Gemini (`gemini-3.1-flash-lite`) | Active: Eligible general conversation & fallback (`GEMINI_ALLOW_PUBLIC_KNOWLEDGE=false`) |
| **Live Voice** | Google Gemini (`gemini-3.8-live`) | Active (Local) / Gated (Prod): Native audio + public knowledge tool |
| **Deferred** | OpenRouter (`nvidia/nemotron-3-ultra-550b-a55b:free`) | Disabled (`OPENROUTER_ENABLED=false`) |

---

## 9. Verified Personal Knowledge & Deterministic Retrieval

- **Heading-Aware Markdown Sync:** Parses owner knowledge sources into Cloudflare D1 with SHA-256 content hashing.
- **Topical Discrimination Filtering:** Prevents single-subject anchor collisions ("Ayush Raj") and returns deterministic abstention when no verified public record matches.
- **Multilingual Normalization:** Supports English, Devanagari Hindi, and Romanized Hinglish.

---

## 10. AyushLM Live Real-Time Voice

- **Server-Mediated Security:** Permanent `GEMINI_API_KEY`, system prompt, and `lookup_public_knowledge` tool declarations never leave the Worker.
- **Shared Concurrency & Budgets:** Atomic D1 leases enforce `1` global / `1` per-visitor active session (`90s` bounded TTL with `25s` independent renewal). Approved Free Tier safeguards: `5` RPM / `90` RPD / `45,000` TPM / `90,000` TPD effective (10% headroom below `6` / `100` / `50,000` / `100,000`), `300s` max duration, and `30s` RMS speech inactivity timeout.
- **Consent & Ephemerality:** Explicit Free Tier disclosure before microphone access; zero permanent audio or transcript storage.

---

## 11. Blue Glass UI & Owner Studio

- Built with React 19, Tailwind CSS, Lucide icons, and GPU-promoted glassmorphism (`backdrop-filter: blur(14px)`).
- Accessible keyboard navigation, `prefers-reduced-motion` support, mobile safe-area handling, and Studio diagnostics distinguishing configured eligibility from observed connectivity.

---

## 12. Privacy & Security

- **Default Private:** `visibility = 'private'` records are isolated at the SQL layer and never sent to external providers.
- **Zero Secrets in Repo:** Credentials live exclusively in Wrangler Secrets (production) and gitignored `.dev.vars` (local).
- **Cryptography:** PBKDF2-HMAC-SHA512 (100,000 iterations) owner auth, `SHA-256` hashed API keys with `timingSafeEqual`, and CSRF origin verification. See [PRIVACY.md](PRIVACY.md) and [SECURITY.md](SECURITY.md).

---

## 13. Developer API & Portfolio Integration

- **Canonical Endpoint:** `POST /v1/chat/completions` (`model: "ayushlm-v1"`, JSON & SSE streaming).
- **Secure Iframe Embedding (`/embed`):** [docs/developers/embedding.md](docs/developers/embedding.md) documents the public-only `/embed` route for `https://www.ayushcmd.me/ai` (`frame-ancestors`, `allow="microphone"`, `?theme=` / validated `postMessage` theme sync, and conversation isolation).
- **Guides & Examples:** [docs/developers/README.md](docs/developers/README.md), [integrations/widget/ayushlm-widget.js](integrations/widget/ayushlm-widget.js), and proxy templates in [integrations/examples/](integrations/examples/).
- **Portfolio Integration (`ayushcmd/portfolio`):** Ready for server-side proxy integration via `AYUSHLM_API_BASE_URL`, `AYUSHLM_API_KEY` (`public:read` scope), and `AYUSHLM_MODEL=ayushlm-v1`.

---

## 14. Technology Stack & Repository Structure

- **Backend:** Hono, TypeScript, Zod, Cloudflare Workers, Cloudflare D1
- **Frontend:** React 19, Vite 6, Tailwind CSS, IndexedDB (`idb`), Web Audio API (`AudioWorklet`)
- **Testing:** Vitest, `jsdom`, `fake-indexeddb`, Python `unittest`, Playwright

```text
AyushLM/
├── apps/
│   ├── gateway/          # Hono Cloudflare Worker API gateway & voice relay
│   └── web/              # React 19 Blue Glass UI, Studio & Pages Functions proxy
├── asset/                # Branding assets (excluded from Apache-2.0) & V2.0 previews
├── data/                 # Public evaluation schemas and fixtures
├── docs/developers/      # OpenAPI 3.1.0 spec & Developer Integration Guide
├── integrations/         # Embeddable widget & Node/Python/Worker proxy examples
├── labs/                 # Evaluation scripts & benchmarks
├── plan-docs/            # ADRs, evaluation reports, progress & handoff docs
├── scripts/              # Setup & visual verification tooling
├── study-lm/             # AI engineering curriculum & learning log
└── tests/                # Python unit test suite
```

---

## 15. Local Development, Testing & Benchmarks

```powershell
# 1. Install dependencies & apply local D1 migrations
npm install
cp .env.example apps/gateway/.dev.vars
npm run d1:migrate:local

# 2. Run all automated test suites & builds
npm test --workspace=apps/gateway
npm test --workspace=apps/web
python -m unittest discover -s tests -v
npm run typecheck --workspace=apps/gateway
npm run typecheck --workspace=apps/web
npm run build --workspace=apps/web
```

- **Production Web Bundle (Local Vite Build):** `399.85 kB` JS (`110.87 kB` gzip), `34.05 kB` CSS (`7.28 kB` gzip).
- **Text & Voice Latency (Observed Local):** Deterministic fast-paths `< 25 ms`; Groq `gpt-oss-20b` median `814.5 ms` (6-call baseline); Gemini `3.8` Live setup `1,287–1,419 ms`, first audio `581–1,456 ms` (synthetic text turns) / `25 ms` post-VAD (synthesized speech), barge-in interruption `142 ms`. *(Sample-limited observations; not guaranteed SLAs.)*

---

## 16. Deployment, Free-Tier Model & Limitations

- **Hosting:** Cloudflare Workers Free + Cloudflare Pages + Cloudflare D1 (`$0.00/month` target).
- **CI/CD:** Branch pushes and PRs run tests, TypeScript and a production build. The proposed [automatic Cloudflare workflow](plan-docs/53-automatic-cloudflare-cicd.md) will deploy verified main commits after owner activation of the protected GitHub `production` environment. It retains a gated manual override; GitHub release publication remains manual. Automatic production deployment has not yet been observed.
- **Known Limitations:** Free-tier provider quotas are shared per project; Gemini Free Tier may use submitted voice/text for product improvement; D1 lease recovery relies on `90s` bounded TTL if a Worker isolate terminates abruptly.

---

## 17. Roadmap, Community, License & Author

- **Community Docs:** [CONTRIBUTING.md](CONTRIBUTING.md) &bull; [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) &bull; [SECURITY.md](SECURITY.md) &bull; [SUPPORT.md](SUPPORT.md) &bull; [ROADMAP.md](ROADMAP.md) &bull; [CITATION.cff](CITATION.cff)
- **License:** Original source code and documentation are licensed under the **Apache License, Version 2.0** ([LICENSE](LICENSE), [NOTICE](NOTICE)). Branding artwork, personal likeness, and personal datasets are excluded ([BRANDING.md](BRANDING.md)). Third-party notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Author:** **Ayush Raj (`ayushcmd`)** — B.S. in Computer Science and Data Analytics, IIT Patna &bull; [GitHub](https://github.com/ayushcmd) &bull; [LinkedIn](https://linkedin.com/in/ayushcmd) &bull; [Portfolio](https://www.ayushcmd.me) &bull; [Contact](https://www.ayushcmd.me/contact) &bull; `ayush_24a12res897@iitp.ac.in`


## Final identity and layout correction — deployed

A focused correction changes deterministic AyushLM identity in English, Hindi and Hinglish, handles explicit V2.0.0 version/model questions, and removes obsolete V1.0 persona text from active prompts. The `ayushlm-v1` developer API identifier remains stable. Voice availability in deterministic introductions follows the `VOICE_ENABLED` binding. The chat header correction from PR #24 is present on the latest main.

The shared Live Voice stage scrolls vertically with a sticky control bar and an orb sized to viewport height. Studio uses a constrained `100dvh` shell with independent main/sidebar scrolling. The rounded composer receives the visible focus ring; dialog content scrolls inside a `100dvh` limit. Settings reports v2.0.0. No voice protocol or database changes are included.

Local gateway tests: 110/110; web tests: 28/28; Python: 15/15, total 153/153. Both TypeScript checks and Vite production build passed. Chromium emulation covered 11 desktop/tablet/mobile/landscape sizes; initial voice heading, Back to Chat and Start Voice Session remained reachable with no horizontal overflow or page errors. `npm audit --omit=dev --audit-level=high` found zero vulnerabilities. This matrix does not replace authenticated Studio or physical-device microphone acceptance.

PR #25 was owner-merged at `fe2dfb0`; Worker and Pages are redeployed. Production evidence and refreshed screenshots are in [the final acceptance report](plan-docs/v2-final-production-acceptance.md). The official release and Issue #10 closure remain pending owner Studio, physical-device and manual publication steps.
