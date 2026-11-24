# 06 — Database Design & Schema Specification

## 1. Storage Engine
AyushLM uses **Cloudflare D1**, a globally distributed, serverless relational database built on SQLite.
- **Local Development:** Emulated by Wrangler using a local SQLite file (`.wrangler/state/v3/d1/...`).
- **Production:** Replicated across Cloudflare's edge network, queried via standard prepared SQL statements.

---

## 2. Entity-Relationship Model

```mermaid
erDiagram
    API_KEYS ||--o{ REQUEST_LOGS : "generates"
    API_KEYS {
        string id PK "UUID"
        string name "Application Name"
        string key_hash UK "SHA-256 Hash of raw key"
        string prefix "First 8 chars for identification"
        string scopes "Comma-separated scopes e.g. public:read"
        integer rate_limit_rpm "Requests per minute limit"
        integer request_count "Total requests served"
        integer is_active "1 = active, 0 = revoked"
        text expires_at "ISO-8601 or NULL"
        text last_used_at "ISO-8601 or NULL"
        text created_at "ISO-8601"
    }

    KNOWLEDGE_RECORDS {
        string id PK "Unique slug e.g. identity-001"
        string category "Category e.g. identity, education"
        string title "Concise record title"
        text content "Factual text content"
        text tags "JSON array of search tags"
        string visibility "public | private"
        text created_at "ISO-8601"
        text updated_at "ISO-8601"
    }

    REQUEST_LOGS {
        string id PK "UUID"
        string key_id FK "References API_KEYS(id)"
        string endpoint "Requested route"
        integer status_code "HTTP status code"
        integer latency_ms "Execution time in ms"
        text created_at "ISO-8601"
    }
```

---

## 3. SQL Table Definitions

### Table: `api_keys`
```sql
CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    prefix TEXT NOT NULL,
    scopes TEXT NOT NULL DEFAULT 'public:read',
    rate_limit_rpm INTEGER NOT NULL DEFAULT 60,
    request_count INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    expires_at TEXT,
    last_used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_active ON api_keys(is_active);
```

### Table: `knowledge_records`
```sql
CREATE TABLE IF NOT EXISTS knowledge_records (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]', -- JSON string array
    visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_knowledge_category ON knowledge_records(category);
CREATE INDEX IF NOT EXISTS idx_knowledge_visibility ON knowledge_records(visibility);
```

### Table: `request_logs` (Admin Analytics only; strictly non-sensitive)
```sql
CREATE TABLE IF NOT EXISTS request_logs (
    id TEXT PRIMARY KEY,
    key_id TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    latency_ms INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (key_id) REFERENCES api_keys(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_request_logs_created_at ON request_logs(created_at);
```

---

## 4. Security & Isolation Invariant
Queries from clients authenticated with `public:read` scope execute exclusively against:
```sql
SELECT id, title, content, tags FROM knowledge_records
WHERE visibility = 'public'
```
Private records are structurally excluded at the SQL level before context formatting or LLM ingestion.
