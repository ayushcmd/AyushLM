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
