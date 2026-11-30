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
- **Full Audit Including Dev Tooling (`npm audit`):** `13` vulnerabilities (`3` moderate, `8` high, `2` critical) across `428` development/build packages (`vitest@2.1.9` + `wrangler@3.114.17`), none of which are bundled into the Cloudflare Workers or Pages production runtime:
  - **`vitest` (`<=4.1.10`) & transitive `tinypool` (`<=2.1.1`), `@vitest/mocker`, `vite-node`:** Advisories `GHSA-5xrq-8626-4rwp` (critical, Vitest UI server), `GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr` (critical, `tinypool` untrusted worker options), `GHSA-82fw-gwwq-j7x9`, `GHSA-qxg6-89mg-rqv8`. *Mitigation:* AyushLM runs `vitest run` in headless CLI mode only (never Vitest UI server or untrusted worker options); remediation requires major `vitest@5.1.2`.
  - **`vite` (`<=6.4.3`) & `esbuild` (`<=0.24.2`):** Advisories `GHSA-587h-7wmj-h5pm`, `GHSA-67mh-4wv8-2f99`, `launch-editor` / `server.fs` dev-server issues. *Mitigation:* Production uses static `vite build`; local dev binds `127.0.0.1` without production secrets.
  - **`wrangler` (`<=4.60.0`) & transitive `miniflare`, `undici`, `ws`, `@fastify/busboy`, `sharp`, `miniflare/node_modules/zod`:** Advisories `GHSA-mrhx-c7xc-m3w5`, `GHSA-96hv-2xvq-fx4p`, `GHSA-58qx-3vcg-4xpx`, `GHSA-x8mw-p69m-v3mx`, `GHSA-gxm5-99cw-xjw9`, `GHSA-f88m-g3jw-g9cj`, `GHSA-rgj7-g3m4-5g8c`, `GHSA-wq5f-xc86-pv6w`, and `undici` client advisories. *Mitigation:* Production `wrangler deploy` / `wrangler pages deploy` only uploads static bundles/scripts over HTTPS to Cloudflare APIs and does not run `miniflare` or process untrusted inputs; remediation requires major `wrangler@4.169.1`.

## 3. Licensing & Attribution Readiness

- `LICENSE` (unmodified Apache License 2.0), `NOTICE`, `BRANDING.md` (explicitly excluding `asset/public/branding/`, `apps/web/public/branding/`, `ayush_datasets/`, and personal assets), and `THIRD_PARTY_NOTICES.md` are verified in place.
