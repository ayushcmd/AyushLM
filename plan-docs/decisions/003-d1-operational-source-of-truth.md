# ADR-003: Cloudflare D1 as Operational Source of Truth with Hybrid Markdown Sync

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Personal Knowledge Storage Architecture

---

## 1. Context & Problem Statement
AyushLM requires a storage mechanism for personal facts, academic records, project technical stacks, and lifestyle preferences.  
Two divergent philosophies exist:
1. **Flat File Git-First:** Storing Markdown files directly in the repository and reading them from disk at runtime.
2. **Pure Database-First:** Entering records directly into a database via an admin UI with no filesystem representation.

Neither pure approach satisfies our requirements:
- Git-first files cannot be queried with indexed relational searches at edge latencies ($< 10$ ms), nor can they enforce strict relational visibility scoping in SQL.
- Pure database-first prevents human authoring in comfortable Markdown editors and eliminates versioned local backups.

---

## 2. Decision
We adopt a **Hybrid Operational Architecture**:
1. **Human Authoring Source:** Plain Markdown documents in `ayush_datasets/` (protected from Git version control if private, or authored locally by the repository owner).
2. **Operational Source of Truth:** **Cloudflare D1** (Serverless distributed SQLite), populated via an automated hybrid synchronization engine (`apps/gateway/src/ingestion/`).
3. **Cryptographic Fingerprinting:** Source files and parsed chunks are fingerprinted with SHA-256 digests. Only changed or new sections trigger D1 database writes.
4. **Referential Integrity:** Foreign keys are strictly enforced (`PRAGMA foreign_keys = ON;`) across sources, records, tags, and aliases.

---

## 3. Consequences

### Positive
- **Sub-10ms Edge Queries:** Cloudflare D1 satisfies public retrieval queries using B-Tree index scans without disk scans.
- **Strict Privacy Scope Isolation:** Public queries execute `WHERE visibility = 'public'`, making data leaks structurally impossible at the SQL level.
- **Idempotency & Zero Overhead:** Re-running the sync engine on unchanged datasets executes in $< 200$ ms with zero database writes.

### Negative / Trade-offs
- Requires running the sync CLI (`npm run knowledge:ingest`) whenever local Markdown files are edited.
- Schema changes require versioned migration files in `apps/gateway/migrations/`.
