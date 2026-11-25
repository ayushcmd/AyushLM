# 48 — Rollback & Disaster Recovery Procedures

> **Date:** 2026-11-25  
> **Status:** APPROVED & TESTED  
> **Milestone:** Phase 7 Reliability & Production Hardening  
> **Applies to:** Cloudflare Workers, Cloudflare Pages, Cloudflare D1, Secrets Management  

---

## 1. Resilience Objectives (RTO & RPO)

AyushLM V1.0 is engineered with edge serverless durability:

| Metric | Target | Verified Architecture |
| :--- | :---: | :--- |
| **Recovery Time Objective (RTO)** | $< 2\text{ minutes}$ | Cloudflare edge instant rollback (Pages deployment alias switch & Worker rollback). |
| **Recovery Point Objective (RPO)** | $0\text{ seconds}$ | Knowledge base is maintained declaratively in Git (`ayush_datasets/`). Restoring D1 takes $< 15\text{ seconds}$ via `ingest_knowledge.ts`. |

---

## 2. Cloudflare Pages Rollback Procedure

Cloudflare Pages maintains immutable deployment snapshots for every deployed commit.

### Instant Dashboard Rollback ($< 30\text{ seconds}$):
1. Navigate to Cloudflare Dashboard -> **Workers & Pages** -> **ayushlm** (Pages).
2. Click **Deployments**.
3. Locate the previous verified deployment ID.
4. Click **Manage Deployment** -> **Rollback to this deployment**.
5. Traffic is routed to the previous build immediately across all edge nodes worldwide.

### CLI Rollback (via Wrangler):
```bash
# List recent Pages deployments
npx wrangler pages deployment list --project-name=ayushlm

# Roll back to specific deployment ID
npx wrangler pages rollback --project-name=ayushlm --deployment-id=<DEPLOYMENT_ID>
```

---

## 3. Cloudflare Worker (`ayushlm-api`) Rollback

Cloudflare Workers supports versioned deployments and instant rollback.

### Instant CLI Rollback:
```bash
# List recent versions
npx wrangler deployments list --name=ayushlm-api

# Roll back to previous version
npx wrangler rollback --name=ayushlm-api
```

---

## 4. D1 Database Disaster Recovery & Ingestion Rebuild

Because personal knowledge in AyushLM is managed declaratively through Markdown sources (`ayush_datasets/`), the D1 database is completely reproducible from scratch in under 30 seconds.

### Method 1: Cold Database Rebuild (Git-to-D1 Sync)
If the remote D1 database experiences corruption or accidental deletion:
```bash
# 1. Apply D1 schema migrations
npx wrangler d1 migrations apply ayushlm-production --remote

# 2. Ingest approved knowledge records
npx tsx apps/gateway/src/ingestion/cli.ts ingest --remote
```
- Total time: $\approx 12\text{ seconds}$.
- Ingests all 99 active public records, 699 tags, and 1,160 multilingual aliases idempotently.

### Method 2: D1 Database Export & Snapshot Backup
To create a local SQL dump of the production database:
```bash
npx wrangler d1 export ayushlm-production --remote --output=./backup_ayushlm_production.sql
```

To restore from an exported snapshot:
```bash
npx wrangler d1 execute ayushlm-production --remote --file=./backup_ayushlm_production.sql
```

---

## 5. Secret & Credential Rollback Protocol

If a secret rotation fails or an incorrect token is uploaded:

```bash
# 1. Inspect configured secret names without exposing values
npx wrangler secret list --name=ayushlm-api

# 2. Re-upload previous valid secret securely via stdin
cat valid_secret.txt | npx wrangler secret put <SECRET_NAME> --name=ayushlm-api
```

### Safety Rules:
- Never commit secret text files to Git.
- Delete temporary verification files immediately after upload.
- Avoid passing secrets as CLI command arguments (which leaks into OS process trees and shell history).
