# 37 — Remote Database Migration & Idempotent Knowledge Synchronization

> **Date:** 2026-11-25  
> **Database:** `ayushlm-production` (`a6242e92-afa1-4255-9e71-4b3f56e404c5`, APAC / `SIN`)  

---

## 1. Schema Migrations Applied (`0001`–`0004`)

| Migration | Scope | Result |
| :--- | :--- | :--- |
| `0001_initial_knowledge_schema.sql` | Knowledge sources, records, tags, aliases, sync conflicts, API keys, request logs | Executed 28 queries in `1.83 ms` |
| `0002_add_owner_sessions_and_rate_limits.sql` | `owner_sessions` & `rate_limit_events` | Executed 8 queries in `0.70 ms` |
| `0003_multi_provider_intelligence.sql` | `inference_settings`, `provider_usage_counters`, `inference_telemetry_events` | Executed 9 queries in `1.08 ms` |
| `0004_groq_only_production_policy.sql` | Adds `ollama_enabled` (`0`), sets `routing_mode='prefer_groq'`, `allow_public_knowledge_external=1` | Executed 4 queries in `0.69 ms` |

## 2. Clean Production Knowledge Ingestion

Updated `apps/gateway/src/ingestion/cli.ts` to support `--remote`, `--db=<name>`, and transaction-free remote batching (since remote D1 HTTP API rejects explicit `BEGIN TRANSACTION; ... COMMIT;`). Only clean approved datasets from `ayush_datasets/` were synced (`0` test fixtures, `0` secrets, `0` local dev sessions).

- **Dry-Run (`--dry-run --remote`):** 4 documents (`education.md`: 24, `identity.md`: 19, `lifestyle.md`: 12, `technical-profile.md`: 44) -> **99 records** (`1,962` SQL statements).
- **Live Sync #1 (`--remote`):** Executed **1,962 queries in `61.51 ms`**, reading 99 rows and writing 9,408 rows (`0.72 MB` DB size).
- **Live Sync #2 (Idempotency Check):** Verified **4 sources**, **99 unchanged records**, **0 added**, **0 updated**, **0 SQL statements**.
- **Verified Relational Counts:** `4` sources, `99` active public records, `0` private records (synthetic verification canary created & hard-deleted cleanly), `699` tags, `1,160` multilingual aliases.
- **Schema Bug Caught & Resolved:** Live Studio testing revealed `POST /v1/admin/knowledge` failed FK constraints on fresh D1 DBs lacking `'admin-manual'` in `knowledge_sources`; added idempotent `INSERT OR IGNORE INTO knowledge_sources` before manual record inserts.
