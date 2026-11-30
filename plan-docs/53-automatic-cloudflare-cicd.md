# Automatic Cloudflare CI/CD — owner activation runbook

Status: implemented on `feat/automatic-cloudflare-cicd`; **automatic production deployment has not yet been observed**. The owner must configure GitHub's production environment and credentials, review the PR, then merge. No release tag or Issue #10 closure is performed by this workflow.

```mermaid
flowchart TD
    A[Feature push or pull request] --> B[CI: tests, types, build, Functions]
    C[Main push or merge] --> B
    B -->|failed| X[No production deployment]
    B -->|successful main push| D[workflow_run: exact CI SHA]
    M[Manual dispatch on main] --> D
    D --> E[Verify trusted SHA, CI success, config and cumulative target changes]
    E -->|docs/tests only, known history| S[Skip deployment]
    E -->|runtime changed| F[Shared production concurrency slot]
    F --> G[Recheck current main and target plan]
    G -->|superseded| S
    G --> H[Capture previous Worker and Pages versions]
    H --> I[Worker deploy and smoke, if needed]
    I --> J[Pages build, Functions deploy and smoke, if needed]
    J -->|pass| K[Record successful target SHAs and sanitized evidence]
    I -->|fail| R[Restore previous compatible versions]
    J -->|fail| R
    R --> T[Recheck smoke; workflow fails]
```

## Triggers and trust boundary

`.github/workflows/ci.yml` validates branch pushes and pull requests to main. For an already-open internal PR, the lightweight push job defers the full suite to the PR event to avoid duplicate execution; a GitHub API failure runs the suite conservatively. It never receives Cloudflare credentials. `.github/workflows/deploy.yml` runs after successful main-push CI through `workflow_run`, or on owner `workflow_dispatch`. The deployment plan rejects PR/fork runs, non-main manual refs, failed CI, an unknown SHA, or an obsolete main SHA. It checks out the CI-verified SHA explicitly, uses the committed lockfile with `npm ci`, and builds before the one step receiving Cloudflare secrets. Concurrency cancels superseded CI runs on each ref.

The deploy job uses the GitHub `production` environment and one `ayushlm-production` concurrency group (`cancel-in-progress: false`). After acquiring the slot, it rechecks main and recomputes the plan so a queued old run cannot overwrite a newer successful deployment. An active deployment is never canceled halfway through.

## Change detection and evidence ledger

GitHub Deployments records successful target SHAs separately as `production-worker` and `production-pages`. The plan diffs **each target's last successful SHA** through the candidate; it therefore includes multiple commits, skipped docs commits and changes after a failed deployment. Gateway runtime/config changes select Worker; web runtime/Pages config changes select Pages; root package/lockfile, shared/unknown inputs and workflow/controller changes select both. Docs, screenshots and tests alone select neither when history is known. Missing/non-ancestor history selects both conservatively. `auto`, `all`, `worker` and `pages` manual choices are available, but a manual target cannot omit another required target.

The final job summary and 30-day sanitized artifact include the source SHA, targets, UTC time, previous and current Worker version and Pages deployment IDs, smoke status and recovery outcome. The first run has no GitHub deployment ledger and therefore selects both targets; it establishes the ledger only after mandatory smoke passes. Cloudflare version IDs and Pages deployment IDs are read through their documented APIs. No D1 migration runs.

## Configuration and smoke protection

The controller validates `apps/gateway/wrangler.toml` against the owner-approved production variables, `ayushlm-api` name and `ayushlm-production` D1 identity. It validates `apps/web/wrangler.toml`, `AYUSHLM_API` service binding and `apps/web/functions/api/[[path]].ts`. Before and after Worker deployment it checks effective Worker variables, D1 binding and required secret **names**; secret values are neither read nor logged. It refuses Pages projects with independent Git deployment enabled. The existing project currently reports `Git Provider: No` in `wrangler pages project list`.

Bounded smoke checks verify homepage 200, healthy V2 API JSON, `ayushlm-v1` with `prefer_groq`, invalid login 401, unauthenticated admin 401, voice enabled/eligible with `gemini-3.8-live` and public knowledge permission, plus active Worker/Pages versions. Retries allow edge propagation. No inference or audio request runs after every deployment.

## Recovery

The workflow captures the previous working Worker version and Pages canonical deployment before changing either target. Worker rollback uses `wrangler rollback <version-id>`; Pages rollback uses Cloudflare's production deployment rollback API. On failure, it restores Pages first, then Worker, and reruns smoke. If Pages cannot be restored, it keeps the candidate Worker to avoid deliberately creating an incompatible pair and fails with an explicit recovery message. The workflow remains failed even after successful rollback. D1 is untouched. Recovery paths are covered by controlled tests; **no live production failure was induced to test rollback**. Cloudflare retains only rollback-eligible versions/deployments for a bounded period, so a missing prior version stops deployment before changes.

## Owner activation and manual control

1. In GitHub **Settings → Environments**, create `production`. Restrict deployment branches to `main` and require the desired owner approval rule. This environment did not exist when inspected for this PR.
2. Add environment secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (neither repository secret name was present when inspected). Use a token scoped to the AyushLM Cloudflare account/project with Workers Scripts Edit and Pages Edit plus only the read permissions needed for version/project inspection. The workflow never needs D1 Write. Do not store the four application secret values in GitHub; they remain on the Worker.
3. Confirm the Pages project still shows no Git provider and the Worker has no separate Git deploy automation. Review and merge the PR personally. **This merge changes both deployment workflows, so its successful main CI will trigger the first automatic Worker-and-Pages deployment**; configure the environment and secrets before merging.
4. Observe `AyushLM CI Pipeline`, then `Production Cloudflare Deployment` on that merge SHA. Confirm the job summary/artifact and live smoke. Until an actual successful run, describe automatic deployment as implemented but not operationally verified.
5. To pause automatic deployment, disable the **Production Cloudflare Deployment** workflow in GitHub Actions. To resume, enable it, verify main CI is green, then use **Run workflow → main → target: auto** to process accumulated changes. `all`, `worker` and `pages` are bounded manual overrides; they cannot bypass CI or required targets. A non-main dispatch fails closed.

Do not publish `v2.0.0`, create a tag, close Issue #10 or change repository visibility through CI/CD. Owner-authenticated Studio and physical-device voice acceptance remain separate release checks.

## Verification matrix before activation

| Case | Pre-merge evidence |
| --- | --- |
| Feature push / PR CI only | Workflow trigger and trust-gate review; PR CI still to verify |
| Main CI success / failure gate | `workflow_run` event condition and `trusted_candidate()` fixture |
| Gateway / web / shared change selection | `test_runtime_change_matrix` |
| Docs/tests-only skip | `test_documentation_only_skips_when_history_known` |
| Missing config and secrets | Config drift and missing-credential fixtures |
| Queued/stale candidate | Shared GitHub concurrency declaration and stale-candidate fixture; live queue not induced |
| Failed prior deployment, cumulative diff | Per-target baseline fixtures; unknown history selects both |
| Worker or Pages failure and partial rollback | Recovery order, Pages rollback failure and ledger failure fixtures; live rollback not induced |
| Smoke failure | Public admin-boundary failure fixture; production smoke remains pending activation |
| Manual target override | Target-union fixture; actual manual run pending owner credentials |
| Secret isolation | Deployment step alone receives Cloudflare credentials; CI/install/build do not |

Pre-merge verification: 110 gateway, 28 web and 32 Python tests passed (170 total); both TypeScript checks, Vite production build, Pages Functions compilation and `actionlint` passed. Production dependency audit: 0 vulnerabilities. Full audit still reports 13 pre-existing development-tool findings (3 moderate, 8 high, 2 critical); deployment runs only committed build tooling on trusted main, and no dependency upgrade is included in this PR.
