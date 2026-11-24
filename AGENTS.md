# AGENTS.md — Persistent Instructions for Coding Agents & Contributors

> **Project:** AyushLM V1.0  
> **Repository:** https://github.com/ayushcmd/AyushLM.git  
> **Author & Owner:** Ayush Raj (`ayushcmd`)  
> **Contact:** `ayush_24a12res897@iitp.ac.in`  
> **Architecture & Role:** Centralized Personal Language Intelligence Platform  

---

## 1. Prime Directives for All Future Sessions

Every AI assistant, agent, or developer working on this codebase **must** strictly adhere to the following protocol:

1. **Context Recovery Protocol:**
   Before executing commands or editing code, ALWAYS read the following documents in order:
   - `AGENTS.md` (this file)
   - `README.md`
   - `plan-docs/PROGRESS.md` (the single source of truth for completion status)
   - `plan-docs/SESSION-HANDOFF.md` (the latest session context and exact next action)
   - `plan-docs/BACKLOG.md`
   - `plan-docs/KNOWN-ISSUES.md`
   - `study-lm/LEARNING-LOG.md`
   Then run `git status` and inspect relevant source code before modifying anything.

2. **Preserve Existing Implementation:**
   Never overwrite or discard working code or established starter documentation without careful inspection and architectural justification. Build incrementally.

3. **Three Parallel Development Tracks:**
   Every feature implementation must maintain three tracks simultaneously:
   - **Planning & Architecture:** `plan-docs/` (Architecture Decision Records, requirements, schemas)
   - **Learning & Conceptual Clarity:** `study-lm/` (Comprehensive technical chapters, math, glossary, labs)
   - **Practical Software Implementation:** Application code, unit/integration tests, and benchmarks.
   *Never neglect documentation or educational chapters while implementing features.*

4. **Branching & Commit Strategy:**
   - The initial foundation commit is created directly on `main`.
   - **After the initial commit, NEVER commit features or fixes directly to `main`.**
   - Create focused branches: `feat/<feature>`, `fix/<bug>`, `docs/<topic>`, `refactor/<target>`, `test/<suite>`, `chore/<task>`.
   - Use strict Conventional Commits format: `type(scope): imperative description`.
   - Review `git status` and staged diffs before every commit. Verify zero secrets or private data.
   - Run tests before committing.

5. **Security, Privacy & Data Protection:**
   - **Default to Private:** All personal knowledge records are private unless explicitly marked public.
   - **Zero Leaks:** Private personal records must NEVER be returned in public API scopes or exposed in public prompts.
   - **Zero Secrets in Git:** Never commit API keys, tokens, credentials, private knowledge files (`data/knowledge.local.json`), databases, or `.env` files.
   - **Never bypass access control or sandbox boundaries.**

6. **Honesty & Verification:**
   - Never report tests or commands as passed unless actually executed.
   - Never fabricate benchmark numbers, token counts, or parameter explanations.
   - Acknowledge missing data and model limitations explicitly.

7. **Cloud Cost & Safety Safeguards:**
   - Target zero monthly operating cost where practical.
   - Never execute destructive commands, expose private endpoints to the public internet, or provision paid cloud infrastructure without explicit approval from Ayush Raj.
   - Scale-to-zero is mandatory for production Cloud Run inference.

8. **Session Handoff Protocol:**
   At the end of every meaningful work session:
   - Run the full test suite.
   - Update `plan-docs/PROGRESS.md` with verifiable checklist statuses.
   - Update `study-lm/LEARNING-LOG.md` with newly introduced concepts.
   - Update `plan-docs/SESSION-HANDOFF.md` with git branch, latest commit, changed files, test results, and the exact next action.
   - Output the structured **Session Completion Report** as specified in the Master Prompt.
