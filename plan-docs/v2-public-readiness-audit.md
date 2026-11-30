# AyushLM V2.0 — Public Repository Readiness & Security Audit

**Date:** 2026-11-30  
**Branch:** `feat/v2.0-final-release`  
**Audit Scope:** Tracked files, `.gitignore` rules, Git commit history, configuration templates, screenshots, evaluation fixtures, and runtime dependencies.

## 1. Secret & Personal Dataset Audit

- **Forbidden Tracked Files Check:** `0` matches (`.dev.vars`, `.env`, `ayush_datasets/`, `.sqlite`, `.db`, `knowledge.local.json` are all excluded and untracked).
- **Working Tree Secret Scan:** `0` secret hits across all tracked text files.
- **Git History Secret Scan (`git log --all -S`):** `0` real API keys or PEM private keys found in commit history. (The 7 historical commits matching `gsk_` contain only regex scrub patterns and short synthetic test fixtures such as `gsk_test_...`.)
- **Screenshots & Fixtures:** `asset/public/previews/v2.0/*.webp` and `plan-docs/evaluation/*.json` contain zero credentials, session cookies, or private knowledge records.

## 2. Dependency Security Audit (`npm audit --omit=dev` & Full Audit)

- **Production Dependencies (`npm audit --omit=dev`):** **`0` vulnerabilities** across all `12` production dependencies. Upgraded `zod` to `^4.6.7`, resolving `GHSA-mrhx-c7xc-m3w5` (`< 4.6.6`, memory exhaustion on oversized constrained collections) with focused regression tests in `apps/gateway/tests/chat_api.test.ts`.
- **Full Audit Including Dev Tooling (`npm audit`):** `13` vulnerabilities (`3` moderate, `8` high, `2` critical) across `428` development/build packages (`wrangler`, `vitest`, `jsdom`, etc.), none of which are bundled into the Cloudflare Workers or Pages production runtime.

## 3. Licensing & Attribution Readiness

- `LICENSE` (unmodified Apache License 2.0), `NOTICE`, `BRANDING.md` (explicitly excluding `asset/public/branding/`, `apps/web/public/branding/`, `ayush_datasets/`, and personal assets), and `THIRD_PARTY_NOTICES.md` are verified in place.
