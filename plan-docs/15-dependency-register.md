# Dependency Register — AyushLM V1.0

> **Status:** Active & Verified  
> **Last Updated:** 2026-11-24  
> **Scope:** Full repository dependencies (Node.js/TypeScript gateway, Python test and evaluation harness, local AI runtimes)

---

## 1. Overview & Dependency Principles

AyushLM strictly enforces a **minimal dependency architecture**:
1. **Zero Unnecessary Bloat:** Favor built-in standard library utilities (Python standard library `urllib`, `json`, `sqlite3`, `unittest`; Node.js standard modules `crypto`, `fs`, `path`) over heavy multi-megabyte transitive dependency trees.
2. **Deterministic Locking:** Lockfiles (`package-lock.json`) are committed to version control to guarantee bit-for-bit reproducible installs across developer workstations and CI/CD pipelines.
3. **Local-First & Edge-Ready:** Runtimes must execute on edge serverless environments (Cloudflare Workers/D1) or locally (Ollama, local SQLite) without requiring paid cloud vendors.
4. **Security & Vulnerability Vigilance:** Direct runtime dependencies are restricted to vetted, high-performance, active open-source packages.

---

## 2. Gateway Runtime Dependencies (`apps/gateway`)

| Package | Version (Spec) | Installed | License | Purpose in Architecture | Justification / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`hono`** | `^4.6.14` | 4.6.14 | MIT | Ultra-fast edge web standards router and API gateway framework. | Zero-dependency, lightweight, native web standard Request/Response support; perfectly compatible with Cloudflare Workers. |
| **`zod`** | `^3.23.8` | 3.23.8 | MIT | TypeScript-first runtime schema validation and static type inference. | Validates query parameters, ingestion schemas, API keys, and knowledge record shapes at runtime with zero native addons. |

---

## 3. Gateway Development & Tooling Dependencies (`apps/gateway`)

| Package | Version (Spec) | Installed | License | Purpose in Architecture |
| :--- | :--- | :--- | :--- | :--- |
| **`wrangler`** | `^3.91.0` | 3.114.17 | MIT / Apache-2.0 | Official Cloudflare Developer Platform CLI; emulates Workers and D1 database locally via workerd. |
| **`vitest`** | `^2.1.5` | 2.1.9 | MIT | High-performance ESM-native unit and integration test runner for TypeScript. |
| **`typescript`** | `^5.6.3` | 5.6.3 | Apache-2.0 | Static type checking and compiler definitions across the codebase. |
| **`tsx`** | `^4.19.2` | 4.19.2 | MIT | Fast, zero-config TypeScript execution engine for CLI scripts (e.g., knowledge ingestion). |
| **`@cloudflare/workers-types`** | `^4.20241112.0` | 4.20241112.0 | MIT | Ambient TypeScript type declarations for Cloudflare Workers runtime APIs (`D1Database`, `ExecutionCtx`, `Env`). |
| **`@types/node`** | `^22.9.0` | 22.9.0 | MIT | Ambient type definitions for Node.js standard library APIs used in local CLI tooling. |

---

## 4. Python Environment Dependencies

The Python inference, evaluation, and test harness (`labs/evaluation/`, `tests/`) runs on Python 3.14+ using standard library modules with zero third-party pip dependencies required:

| Module | Scope | Standard Library? | Purpose |
| :--- | :--- | :--- | :--- |
| `urllib.request` | Evaluation & Chat Client | Yes | HTTP client for local Ollama REST endpoints (`/api/chat`, `/api/generate`). |
| `json` | Evaluation, Data, Datasets | Yes | Parsing fixtures, evaluation datasets, and LLM JSON streams. |
| `sqlite3` | Local Storage & Verification | Yes | Direct inspection and validation of local SQLite / D1 databases. |
| `hashlib` | Security & Ingestion | Yes | Cryptographic SHA-256 fingerprinting for hybrid dataset synchronization. |
| `re` | Parsing & Tokenization | Yes | Unicode-aware regex matching, heading boundary extraction, and text normalization. |
| `unittest` | Quality Assurance | Yes | 15+ automated unit tests covering prompts, inference, and authorization. |
| `time` & `datetime` | Performance & Latency | Yes | Nanosecond/millisecond timing for TTFT and token generation speed measurement. |

---

## 5. Host Runtimes & External Binaries

| System Tool | Version (Local) | Authentication | Role in AyushLM |
| :--- | :--- | :--- | :--- |
| **Node.js** | `v24.14.0` | N/A | Host JavaScript/TypeScript runtime for monorepo scripts and tools. |
| **npm** | `11.20.0` | N/A | Package manager and workspaces orchestrator. |
| **Python** | `3.14.3` | N/A | Evaluation harness, dataset security scanning, and benchmark execution. |
| **Ollama** | `0.40.17` | Local loopback (`127.0.0.1:11434`) | Local GGUF LLM inference server running `ayushlm-v1` and `qwen3:0.6b`. |
| **Wrangler / Cloudflare CLI** | `3.114.17` | OAuth logged in (`ayushcmd08@gmail.com`) | Cloudflare edge development and D1 database management. |
| **GitHub CLI (`gh`)** | Installed | Authenticated (`ayushcmd`) | Remote repository, pull request, and release management. |

---

## 6. Audit & Vulnerability Policy

- **Lockfile Enforcement:** All modifications to dependencies must update `package-lock.json`.
- **Transitive Scrutiny:** `npm audit` findings are monitored. High/critical advisories in dev dependencies (such as build toolchains) are reviewed against the build environment boundary.
- **Licensing Compliance:** Only permissive licenses (MIT, Apache 2.0, BSD-3-Clause) are admitted. Copyleft (GPL) dependencies are strictly barred to maintain project freedom and distribution flexibility.
