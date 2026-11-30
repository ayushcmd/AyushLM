# AyushLM V2.0 — Public Repository Readiness & Security Audit

**Date:** 2026-11-30  
**Branch:** `feat/v2.0-final-release`  
**Audit Scope:** Tracked files, `.gitignore` rules, Git commit history, configuration templates, screenshots, evaluation fixtures, and runtime dependencies.

## 1. Secret & Personal Dataset Audit

- **Forbidden Tracked Files Check:** `0` matches (`.dev.vars`, `.env`, `ayush_datasets/`, `.sqlite`, `.db`, `knowledge.local.json` are all excluded and untracked).
- **Working Tree Secret Scan:** `0` secret hits across all tracked text files.
- **Git History Secret Scan (`git log --all -S`):** `0` real API keys or PEM private keys found in commit history. (The 7 historical commits matching `gsk_` contain only regex scrub patterns and short synthetic test fixtures such as `gsk_test_...`.)
- **Screenshots & Fixtures:** `asset/public/previews/v2.0/*.webp` and `plan-docs/evaluation/*.json` contain zero credentials, session cookies, or private knowledge records.

## 2. Dependency Security Audit (`npm audit --omit=dev`)

- **Finding:** `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`, high severity — memory exhaustion on oversized constrained collections; fix requires breaking major upgrade to `zod@4.6.7`).
- **Mitigation & Status:** All Gateway Zod schemas operate on bounded inputs (`max(200)`, `max(500)`, `16 KB` audio chunks). Major upgrade to `zod@4.x` is deferred to avoid breaking schema changes during release freeze; documented honestly for owner awareness.

## 3. Licensing & Attribution Readiness

- `LICENSE` (unmodified Apache License 2.0), `NOTICE`, `BRANDING.md` (explicitly excluding `asset/public/branding/`, `apps/web/public/branding/`, `ayush_datasets/`, and personal assets), and `THIRD_PARTY_NOTICES.md` are verified in place.
