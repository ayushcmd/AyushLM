# Chapter 34 — CI/CD & Release Engineering for Edge Serverless AI

> **Phase 7 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [.github/workflows/ci.yml](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/.github/workflows/ci.yml), [.github/workflows/deploy.yml](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/.github/workflows/deploy.yml), [plan-docs/46-ci-cd-and-pages-functions-regression-prevention.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/46-ci-cd-and-pages-functions-regression-prevention.md)

---

## 1. Release Engineering for Edge Monorepos

Modern full-stack applications combine frontend user interfaces, backend API workers, database migrations, and AI evaluation suites in a single repository (monorepo).

Release engineering establishes the automated pipelines that take code from a local feature branch to global edge production safely, deterministically, and with zero downtime.

```text
  Developer Commit (feat/*)
             │
             ▼
  GitHub Pull Request
             │
             ▼  GitHub Actions CI (ci.yml)
  ┌───────────────────────────────────────────────────────────┐
  │ 1. Zero Secrets & Lockfile Audit                          │
  │ 2. Dual TypeScript Typechecks (apps/gateway & apps/web)   │
  │ 3. Automated Vitest Suites (54 Gateway + 15 Web)          │
  │ 4. Python Evaluation Suites (15 tests)                    │
  │ 5. Web Bundle Size Gate (<= 450 kB)                       │
  │ 6. Pages Functions Structural Check (Anti-405)            │
  └──────────────────────────┬────────────────────────────────┘
                             │
                             ▼  Owner Merge to main
  Manual Approval / Tagged Release
                             │
                             ▼  GitHub Actions CD (deploy.yml)
  ┌───────────────────────────────────────────────────────────┐
  │ 1. Deploy Cloudflare Worker (ayushlm-api)                 │
  │ 2. Deploy Cloudflare Pages (with --cwd apps/web)          │
  │ 3. Automated Smoke Probe (/api/health 200, anti-405)      │
  └───────────────────────────────────────────────────────────┘
```

---

## 2. The Cloudflare Pages Functions Working Directory Trap

A critical discovery in edge serverless release engineering is how Cloudflare Pages packages edge functions.

### The Defect:
When running `wrangler pages deploy dist` from the root of a monorepo, Wrangler looks for `./functions` relative to the root directory. If the functions reside in `apps/web/functions`, Wrangler fails to detect them and silently deploys a purely static site.

### The Consequences:
1. Static web servers reject `POST` requests with HTTP `405 Method Not Allowed`.
2. Service Bindings to backend Workers (`AYUSHLM_API`) are completely omitted.
3. Administrative studio logins fail immediately.

### The Architectural Fix:
Always deploy with explicit workspace isolation:
```bash
# In package.json
"deploy:pages": "npm run deploy --workspace=apps/web"

# In apps/web/package.json
"deploy": "wrangler pages deploy dist --project-name=ayushlm"
```
Or in GitHub Actions:
```yaml
- name: Deploy Cloudflare Pages
  working-directory: apps/web
  run: npx wrangler pages deploy dist --project-name=ayushlm
```

---

## 3. Automated Smoke Probing as a Deployment Gate

Deployments must never be assumed successful simply because the CLI exited with code 0. Automated pipelines must execute active **Post-Deployment Smoke Probes**:

```bash
# 1. Health check via Pages Functions proxy
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" https://ayushlm.pages.dev/api/health)
if [ "$HTTP_STATUS" != "200" ]; then
  echo "CRITICAL: Edge proxy failed health check with $HTTP_STATUS"
  exit 1
fi

# 2. Anti-405 probe on POST routes
LOGIN_STATUS=$(curl -s -X POST -o /dev/null -w "%{http_code}" https://ayushlm.pages.dev/api/auth/login)
if [ "$LOGIN_STATUS" == "405" ]; then
  echo "CRITICAL: Pages Functions missing; 405 Method Not Allowed detected!"
  exit 1
fi
```

---

## 4. Semantic Versioning & Release Hygiene

AyushLM adheres to **Semantic Versioning 2.0.0** (`MAJOR.MINOR.PATCH`):
- `MAJOR`: Breaking changes to API contracts or removal of supported models.
- `MINOR`: New features, endpoints, or evaluation suites (backward compatible).
- `PATCH`: Bug fixes, security hardening, or documentation expansions.

### Release Tagging Protocol:
Official releases are created on `main` using Git annotated tags:
```bash
git tag -a v1.0.0 -m "Release v1.0.0 — Official AyushLM Production Platform"
git push origin v1.0.0
```

---

## 5. Summary & Key Takeaways

1. **Test Before You Merge:** Run static analysis, typechecking, and unit tests on every pull request.
2. **Beware Monorepo Paths:** Always run deployment tooling from the specific package directory where configuration files reside.
3. **Smoke Probe Everything:** Verify actual production HTTP status codes before declaring a release complete.
