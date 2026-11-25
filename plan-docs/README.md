# Plan Docs — Living Architecture & Project Governance

Welcome to the central planning, architecture, and tracking registry for **AyushLM V1.0**.
These documents serve as the living blueprints for the system's design, security, database modeling, and deployment lifecycle.

---

## Document Index

| File | Purpose |
| :--- | :--- |
| [00-project-charter.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/00-project-charter.md) | Vision, objectives, non-goals, and success metrics. |
| [01-requirements.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/01-requirements.md) | Functional, non-functional, and interface requirements. |
| [02-tech-stack.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/02-tech-stack.md) | Component-by-component technology stack selection and rationale. |
| [03-environment-setup.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/03-environment-setup.md) | Verified local workstation setup, tooling versions, and hardware specs. |
| [04-system-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/04-system-architecture.md) | End-to-end system topology, component interactions, and data flow. |
| [05-development-roadmap.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/05-development-roadmap.md) | Phase-by-phase milestones, tasks, and acceptance criteria. |
| [06-database-design.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/06-database-design.md) | Cloudflare D1 / SQLite schema, migrations, indexing, and data models. |
| [07-api-design.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/07-api-design.md) | OpenAPI / OpenAI-compatible endpoint specifications and request schemas. |
| [08-security-and-privacy.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/08-security-and-privacy.md) | Threat modeling, API key hashing, prompt injection defenses, and isolation. |
| [09-ui-ux-design.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/09-ui-ux-design.md) | Frontend architecture, design system, dashboard wireframes, and states. |
| [10-testing-strategy.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/10-testing-strategy.md) | Test hierarchy: unit, integration, RAG evaluation, and benchmark suites. |
| [11-cloud-deployment.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/11-cloud-deployment.md) | Google Cloud Run, Cloudflare Workers, Pages, and container deployment. |
| [12-cost-and-resource-management.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/12-cost-and-resource-management.md) | Zero-cost budget planning, quotas, scale-to-zero, and billing alerts. |
| [13-release-checklist.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/13-release-checklist.md) | Production launch criteria, verification gates, and tagging procedure. |
| [14-phase-1-evaluation-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/14-phase-1-evaluation-report.md) | Phase 1 baseline evaluation report (`21/30` grounded vs `6/30` base Qwen3). |
| [15-dependency-register.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/15-dependency-register.md) | Audited dependency inventory across workspaces. |
| [16-phase-2-evaluation-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/16-phase-2-evaluation-report.md) | Phase 2 personalized RAG evaluation baseline report (`21/25`). |
| [17-latency-profiling-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/17-latency-profiling-report.md) | Cold/warm latency breakdown & Qwen3 thinking-mode diagnosis. |
| [18-api-integration-guide.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/18-api-integration-guide.md) | Scoped API key integration examples for external consumers. |
| [19-manual-conversation-failure-analysis.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/19-manual-conversation-failure-analysis.md) | Forensic 9+1 manual conversation root-cause audit and verified fixes. |
| [20-hybrid-intelligence-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/20-hybrid-intelligence-architecture.md) | Phase 5 Hybrid Routing (Routes A–F) architecture and sequence flows. |
| [21-retrieval-and-context-optimization.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/21-retrieval-and-context-optimization.md) | Normalizer, Roman numeral curriculum preservation, negative stub & abstention guards. |
| [22-security-hardening-audit.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/22-security-hardening-audit.md) | Cryptographic, CSRF, login lockout, rate-limit burst, and prompt-injection audit. |
| [23-phase-5-evaluation-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/23-phase-5-evaluation-report.md) | Empirical Phase 5 evaluation across Suites A–F and live browser verification. |
| [24-model-capacity-and-production-readiness.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/24-model-capacity-and-production-readiness.md) | Qwen3 0.6B capacity assessment, Phase 6 model options, and readiness sign-off. |
| [25-multi-provider-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/25-multi-provider-architecture.md) | Capability-typed `ProviderRegistry`, metadata, and circuit-breaker architecture (Phase 5B). |
| [26-groq-integration-and-model-selection.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/26-groq-integration-and-model-selection.md) | Zero-SDK hosted Groq GPT-OSS adapter, parameter rules, and header normalization. |
| [27-intelligent-routing-and-fallback-design.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/27-intelligent-routing-and-fallback-design.md) | Six canonical policy routes, strategies, single-hop failover, and midstream stream safety. |
| [28-external-inference-privacy-and-data-policy.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/28-external-inference-privacy-and-data-policy.md) | Fail-closed external privacy gate, secret scrubbing, and Groq data-retention posture. |
| [29-rate-limit-quota-and-cost-management.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/29-rate-limit-quota-and-cost-management.md) | Atomic D1 quota headroom reservation, reconciliation, and `$0.00` cost governance. |
| [30-conversational-intelligence-and-natural-dialogue.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/30-conversational-intelligence-and-natural-dialogue.md) | Casual chat, humor, creative hypotheticals, Helpful Uncertainty, and general-query fixes. |
| [31-advanced-project-retrieval-and-entity-tracking.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/31-advanced-project-retrieval-and-entity-tracking.md) | Dynamic 38-record D1 project catalog, non-repeating `"other projects"`, and ordinal continuity. |
| [32-phase-5b-evaluation-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/32-phase-5b-evaluation-report.md) | Phase 5B empirical benchmark (`76/76` unit, `18/18` live eval, browser E2E). |
| [33-future-multimodal-architecture-roadmap.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/33-future-multimodal-architecture-roadmap.md) | Extensibility contracts for future STT, TTS, vision, and search capabilities. |
| [34-phase6-revised-production-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/34-phase6-revised-production-architecture.md) | Phase 6 Groq-only Cloudflare Free production architecture and Service Binding topology. |
| [35-cloudflare-pages-workers-d1-deployment.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/35-cloudflare-pages-workers-d1-deployment.md) | Live Cloudflare Pages, Workers (`ayushlm-api`), and D1 (`ayushlm-production`) deployment record. |
| [36-production-environment-and-secret-management.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/36-production-environment-and-secret-management.md) | Non-secret production `[vars]`, Wrangler encrypted Secrets, and Owner password rotation CLI. |
| [37-remote-database-migration-and-knowledge-sync.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/37-remote-database-migration-and-knowledge-sync.md) | Remote D1 migrations `0001–0004`, `--remote` ingestion, and idempotent `99`-record verification. |
| [38-production-verification-and-benchmarks.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/38-production-verification-and-benchmarks.md) | Live production E2E tests (`83/83` unit, `18/18` HTTPS eval, live Chromium screenshots). |
| [39-production-security-posture-and-privacy-audit.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/39-production-security-posture-and-privacy-audit.md) | Production cookie, CSRF, CORS, canary private isolation, and edge WAF audit. |
| [40-free-tier-limits-cost-and-capacity-plan.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/40-free-tier-limits-cost-and-capacity-plan.md) | Free-tier quotas (`100k` Workers/day, `10ms` CPU, Groq `900` RPD safety cap, `$0.00/mo`). |
| [41-production-operations-monitoring-and-rollback.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/41-production-operations-monitoring-and-rollback.md) | Live telemetry health checks, secret rotation, re-sync, and rollback playbook. |
| [42-v2-apple-glass-and-multimodal-roadmap.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/42-v2-apple-glass-and-multimodal-roadmap.md) | Post-V1.0 Apple-inspired Liquid Glass refresh and Groq/self-hosted multimodal roadmap. |
| [PROGRESS.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/PROGRESS.md) | **Single source of truth** for project completion percentage and checklist. |
| [SESSION-HANDOFF.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/SESSION-HANDOFF.md) | Inter-session handoff record, git state, and exact next actions. |
| [BACKLOG.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/BACKLOG.md) | Prioritized backlog of enhancements and future ideas. |
| [KNOWN-ISSUES.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/KNOWN-ISSUES.md) | Active bugs, edge cases, and runtime discrepancies. |
| [decisions/README.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/decisions/README.md) | Architecture Decision Records (ADRs). |

---

## Maintenance Guidelines
1. Update `PROGRESS.md` whenever a task's acceptance criteria are verified.
2. Update `SESSION-HANDOFF.md` at the conclusion of every development session.
3. Every major architectural deviation must be recorded as an ADR under `decisions/`.
