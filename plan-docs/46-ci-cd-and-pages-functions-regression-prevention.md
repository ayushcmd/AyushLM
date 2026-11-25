# 46 — CI/CD Pipeline & Cloudflare Pages Functions Regression Prevention

> **Date:** 2026-11-25  
> **Status:** APPROVED & IMPLEMENTED  
> **Milestone:** Phase 7 CI/CD & Deployment Hardening  
> **Target:** Automated Verification, Regression Elimination, and Cloudflare Pages Functions Integrity  

---

## 1. Context & Root Cause Analysis of Pre-Phase 7 Failure

During Phase 6 deployment, an operational failure occurred where logging into the production Studio at `https://ayushlm.pages.dev/studio` returned HTTP `405 Method Not Allowed`.

### Root Cause Diagnosis:
1. **Working Directory Mismatch:** When `wrangler pages deploy apps/web/dist` was invoked from the monorepo root directory, Wrangler scanned for a `./functions` directory relative to the current working directory (`c:\Projects\1.GITHUB-ayushcmd\AyushLM\functions`), which did not exist.
2. **Missing Edge Proxy Functions:** The actual Pages Functions proxy code was located at `apps/web/functions/api/[[path]].ts`. Because the deploy command ran from root without setting the workspace working directory, Cloudflare Pages deployed as a pure static Single Page Application (SPA) without edge Functions.
3. **HTTP 405 on POST Requests:** Without the Functions proxy, static Pages asset servers reject `POST` requests to `/api/auth/login` with `405 Method Not Allowed` because static web servers cannot accept `POST` writes on static file paths.
4. **Service Binding Disconnection:** The `AYUSHLM_API` Service Binding configured in `apps/web/wrangler.toml` was never compiled or mounted into the Pages deployment runtime.

---

## 2. Structural Regression Prevention Architecture

To guarantee that this operational defect can never recur, AyushLM V1.0 establishes four defensive layers:

```text
Layer 1: Monorepo Package Script Safeguards (npm run deploy:pages --workspace=apps/web)
                      │
Layer 2: CI Static Analysis & Directory Checks (.github/workflows/ci.yml)
                      │
Layer 3: Controlled Workflow Dispatch & Enforced CWD (.github/workflows/deploy.yml)
                      │
Layer 4: Post-Deployment Smoke Probing (Anti-405 & Anti-SPA fallback checks)
```

### Layer 1: Workspace Package Script Safeguards
In root `package.json`, deployment scripts strictly enforce `--workspace=apps/web` or explicit `--cwd apps/web`:
```json
{
  "scripts": {
    "deploy:pages": "npm run deploy --workspace=apps/web",
    "deploy:worker": "npm run deploy --workspace=apps/gateway"
  }
}
```
Inside `apps/web/package.json`:
```json
{
  "scripts": {
    "deploy": "wrangler pages deploy dist --project-name=ayushlm"
  }
}
```
Executing from within `apps/web` guarantees Wrangler automatically detects `apps/web/functions` and bundles the `api/[[path]].ts` proxy alongside the frontend static assets.

### Layer 2: Automated CI Static & Structural Verification
In `.github/workflows/ci.yml`, the pipeline checks for the presence of `apps/web/functions/api/[[path]].ts` and `apps/web/wrangler.toml` with the `AYUSHLM_API` binding before permitting any build:
- Verifies that `functions/api/[[path]].ts` exists and exports `onRequest`.
- Verifies that `apps/web/wrangler.toml` defines `[[services]]` binding `AYUSHLM_API` to `ayushlm-api`.
- Validates all TypeScript across `apps/gateway` and `apps/web`.
- Runs full test suites: 54 Gateway tests, 15 Web tests, 15 Python tests (84 total).

### Layer 3: Controlled Deployment Pipeline (`deploy.yml`)
Production deployments are managed via manual approval or strict release triggers:
- Enforces working directory: `working-directory: apps/web` when running `npx wrangler pages deploy dist --project-name=ayushlm`.
- Ensures secrets are never printed in GitHub Actions step logs.

### Layer 4: Mandatory Post-Deployment Smoke Verification
Immediately following any deployment, the automated workflow executes active HTTP health probes:
1. `GET https://ayushlm.pages.dev/api/health` must return `200 OK` with JSON `{"status": "ok"}` (verifies Functions proxy + Worker Service Binding).
2. `POST https://ayushlm.pages.dev/api/auth/login` with an empty JSON body must return `401 Unauthorized` (or `400 Bad Request`), **NEVER** `405 Method Not Allowed`. If a `405` is observed, the workflow immediately triggers a high-severity alert.

---

## 3. GitHub Actions CI/CD Specifications

### Continuous Integration (`.github/workflows/ci.yml`):
- **Triggers:** Pull requests to `main`, pushes to `main`.
- **Jobs:**
  1. `audit-and-lint`: Monorepo lockfile hygiene, zero credentials check, markdown formatting.
  2. `typecheck`: TypeScript compilation for `apps/gateway` and `apps/web`.
  3. `test-gateway`: Vitest unit and integration test suite (54 tests).
  4. `test-web`: Vitest component and security test suite (15 tests).
  5. `test-python`: Python evaluation and benchmark test suite (15 tests).
  6. `build-web`: Production Vite bundle compilation (`apps/web/dist`) with bundle budget checks ($\le 450\text{ kB}$ uncompressed).
  7. `validate-pages-structure`: Ensures `apps/web/functions/api/[[path]].ts` is present and well-formed.

### Continuous Deployment (`.github/workflows/deploy.yml`):
- **Triggers:** `workflow_dispatch` (Manual with owner approval) or official GitHub Release publication.
- **Environments:** `production` with required approvals.
- **Steps:**
  1. Checkout repository & setup Node.js 24.
  2. Install dependencies with `npm ci`.
  3. Build web frontend bundle (`npm run build --workspace=apps/web`).
  4. Deploy `ayushlm-api` Cloudflare Worker with `npx wrangler deploy` from `apps/gateway`.
  5. Deploy `ayushlm` Cloudflare Pages with `npx wrangler pages deploy dist --project-name=ayushlm` strictly from `apps/web`.
  6. Execute post-deployment smoke tests validating edge routing, latency, and proxy health.

---

## 4. Verification Summary

This multi-layer architecture guarantees that the missing Pages Functions regression is permanently prevented, preserving high-availability edge routing for both public visitors and Studio administrative access.
