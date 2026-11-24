# 06 — Database Design & Schema Specification (AyushLM V1.0)

> **Status:** Production-Grade Initial Schema Applied & Verified  
> **Target Engine:** Cloudflare D1 (Edge SQLite Relational Engine)  
> **Local Emulation:** Wrangler local D1 (`.wrangler/state/v3/d1`)  
> **Last Updated:** 2026-11-24

---

## 1. Storage Architecture Overview

AyushLM utilizes **Cloudflare D1**, a globally distributed, serverless relational database built on SQLite with zero-egress cost.
- **Operational Source of Truth:** Cloudflare D1 holds the active, structured, index-backed knowledge records, API keys, rate limits, audit telemetry, and conflict states.
- **Human Authoring Source:** Plain Markdown documents in `ayush_datasets/` (protected from public version control if private, or managed locally by the repository owner).
- **Hybrid Synchronization Engine:** A deterministic sync engine computes SHA-256 cryptographic hashes for whole documents and individual heading-aware chunks, updating D1 incrementally with conflict detection.
- **Foreign Key Enforcement:** Foreign key constraints are explicitly enabled (`PRAGMA foreign_keys = ON;`) to ensure referential integrity across sources, records, tags, and aliases.

---

## 2. Entity-Relationship Model

```mermaid
erDiagram
    KNOWLEDGE_SOURCES ||--o{ KNOWLEDGE_RECORDS : "contains"
    KNOWLEDGE_SOURCES ||--o{ SYNC_CONFLICTS : "triggers"
    KNOWLEDGE_RECORDS ||--o{ KNOWLEDGE_TAGS : "indexed by"
    KNOWLEDGE_RECORDS ||--o{ KNOWLEDGE_ALIASES : "identified by"
    API_KEYS ||--o{ REQUEST_LOGS : "authorizes"

    KNOWLEDGE_SOURCES {
        string id PK "Unique source slug (e.g. src-identity)"
        string file_path UK "Relative path (e.g. ayush_datasets/identity.md)"
        string source_type "markdown | json | manual"
        string content_hash "SHA-256 hex digest of entire file"
        integer version "Monotonically increasing version counter"
        integer record_count "Number of active parsed records"
        text last_synced_at "ISO-8601 timestamp"
        text created_at "ISO-8601 timestamp"
        text updated_at "ISO-8601 timestamp"
    }

    KNOWLEDGE_RECORDS {
        string id PK "Deterministic slug (e.g. identity-basic-identity)"
        string source_id FK "References knowledge_sources(id)"
        string heading_path "Full heading path (H1 > H2 > H3)"
        string title "Concise section title"
        text content "Clean markdown or tabular section content"
        string category "identity | education | technical | lifestyle"
        string visibility "public | private"
        string language "en | hi | hi-Latn (Hinglish)"
        string content_hash "SHA-256 hex digest of section content"
        integer version "Chunk revision counter"
        string status "active | archived | draft"
        text metadata "JSON object for extra metadata"
        text created_at "ISO-8601 timestamp"
        text updated_at "ISO-8601 timestamp"
    }

    KNOWLEDGE_TAGS {
        string record_id PK,FK "References knowledge_records(id)"
        string tag PK "Normalized keyword or entity tag"
    }

    KNOWLEDGE_ALIASES {
        string id PK "UUID"
        string record_id FK "References knowledge_records(id)"
        string alias "Alternative name, Hindi, or Hinglish query variant"
        string language "en | hi | hi-Latn"
    }

    SYNC_CONFLICTS {
        string id PK "UUID"
        string source_id FK "References knowledge_sources(id)"
        string record_id "Associated record slug"
        string source_content_hash "Incoming file section hash"
        string db_content_hash "Current database record hash"
        string conflict_type "hash_mismatch | deleted_upstream | validation_error"
        string status "unresolved | resolved | ignored"
        text resolution "Details of resolution action"
        text created_at "ISO-8601 timestamp"
    }

    API_KEYS {
        string id PK "UUID"
        string name "Application or consumer name"
        string key_hash UK "SHA-256 hash of the bearer token"
        string prefix "First 8 characters (e.g. ayush_live_...)"
        string scopes "Comma-separated scopes (e.g. public:read)"
        integer rate_limit_rpm "Requests per minute limit"
        integer request_count "Total requests served"
        integer is_active "1 = active, 0 = revoked"
        text expires_at "ISO-8601 or NULL"
        text last_used_at "ISO-8601 or NULL"
        text created_at "ISO-8601 timestamp"
    }

    REQUEST_LOGS {
        string id PK "UUID"
        string key_id FK "References api_keys(id)"
        string endpoint "Accessed route"
        integer status_code "HTTP status code"
        integer latency_ms "Execution time in milliseconds"
        text created_at "ISO-8601 timestamp"
    }
```

---

## 3. Physical Schema Definition (`migrations/0001_initial_knowledge_schema.sql`)

### 3.1 `knowledge_sources`
Tracks each ingested document source, its cryptographic fingerprint, and sync metadata.
```sql
CREATE TABLE IF NOT EXISTS knowledge_sources (
    id TEXT PRIMARY KEY,
    file_path TEXT NOT NULL UNIQUE,
    source_type TEXT NOT NULL DEFAULT 'markdown',
    content_hash TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    record_count INTEGER NOT NULL DEFAULT 0,
    last_synced_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sources_path ON knowledge_sources(file_path);
CREATE INDEX IF NOT EXISTS idx_sources_hash ON knowledge_sources(content_hash);
```

### 3.2 `knowledge_records`
Heading-aware chunked records representing distinct facts, credentials, academic history, or skills.
```sql
CREATE TABLE IF NOT EXISTS knowledge_records (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    heading_path TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL,
    visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')) DEFAULT 'public',
    language TEXT NOT NULL DEFAULT 'en',
    content_hash TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'draft')),
    metadata TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (source_id) REFERENCES knowledge_sources(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_records_source_id ON knowledge_records(source_id);
CREATE INDEX IF NOT EXISTS idx_records_category ON knowledge_records(category);
CREATE INDEX IF NOT EXISTS idx_records_visibility ON knowledge_records(visibility);
CREATE INDEX IF NOT EXISTS idx_records_status ON knowledge_records(status);
CREATE INDEX IF NOT EXISTS idx_records_content_hash ON knowledge_records(content_hash);
CREATE INDEX IF NOT EXISTS idx_records_vis_cat ON knowledge_records(visibility, category);
```

### 3.3 `knowledge_tags`
Normalized tag lookup enabling fast multi-token filtering without full-table scans.
```sql
CREATE TABLE IF NOT EXISTS knowledge_tags (
    record_id TEXT NOT NULL,
    tag TEXT NOT NULL,
    PRIMARY KEY (record_id, tag),
    FOREIGN KEY (record_id) REFERENCES knowledge_records(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tags_tag ON knowledge_tags(tag);
CREATE INDEX IF NOT EXISTS idx_tags_record ON knowledge_tags(record_id);
```

### 3.4 `knowledge_aliases`
Multilingual alias registry supporting English, Hindi (Devanagari), and Hinglish (Latin script) synonyms.
```sql
CREATE TABLE IF NOT EXISTS knowledge_aliases (
    id TEXT PRIMARY KEY,
    record_id TEXT NOT NULL,
    alias TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en',
    FOREIGN KEY (record_id) REFERENCES knowledge_records(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_aliases_alias ON knowledge_aliases(alias);
CREATE INDEX IF NOT EXISTS idx_aliases_record ON knowledge_aliases(record_id);
CREATE INDEX IF NOT EXISTS idx_aliases_lang ON knowledge_aliases(language);
```

### 3.5 `sync_conflicts`
Records non-destructive conflict events when upstream changes conflict with local overrides.
```sql
CREATE TABLE IF NOT EXISTS sync_conflicts (
    id TEXT PRIMARY KEY,
    source_id TEXT NOT NULL,
    record_id TEXT,
    source_content_hash TEXT,
    db_content_hash TEXT,
    conflict_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unresolved' CHECK (status IN ('unresolved', 'resolved', 'ignored')),
    resolution TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (source_id) REFERENCES knowledge_sources(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_conflicts_source ON sync_conflicts(source_id);
CREATE INDEX IF NOT EXISTS idx_conflicts_status ON sync_conflicts(status);
```

### 3.6 `api_keys` & `request_logs`
Manages multi-tenant authorization and telemetry.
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
CREATE INDEX IF NOT EXISTS idx_request_logs_key_id ON request_logs(key_id);
```

---

## 4. Query Patterns & Performance Guarantees

1. **Strict Visibility Boundary:**
   Every query initiated by public endpoints strictly filters at SQL level:
   ```sql
   SELECT r.id, r.heading_path, r.title, r.content, r.category
   FROM knowledge_records r
   WHERE r.visibility = 'public' AND r.status = 'active';
   ```
   Composite index `idx_records_vis_cat (visibility, category)` ensures $O(\log N)$ index scans.

2. **Multilingual Alias Match:**
   ```sql
   SELECT r.id, r.heading_path, r.title, r.content, a.alias, a.language
   FROM knowledge_records r
   JOIN knowledge_aliases a ON r.id = a.record_id
   WHERE a.alias = ? AND r.visibility = 'public' AND r.status = 'active';
   ```

3. **Tag-Based Inverted Search:**
   ```sql
   SELECT r.id, r.heading_path, r.title, r.content
   FROM knowledge_records r
   JOIN knowledge_tags t ON r.id = t.record_id
   WHERE t.tag IN (?, ?, ?) AND r.visibility = 'public' AND r.status = 'active'
   GROUP BY r.id;
   ```
