-- Migration: 0001_initial_knowledge_schema.sql
-- Description: Core schema for AyushLM V1.0 Knowledge Engine, Hybrid Sync, API keys and request logs.

PRAGMA foreign_keys = ON;

-- 1. Knowledge Sources Table (Tracks ingested Markdown files, hashes, and sync state)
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

-- 2. Knowledge Records Table (Heading-aware chunks of structured personal facts)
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

-- 3. Knowledge Tags Table (Normalized indexed tags for multi-keyword retrieval)
CREATE TABLE IF NOT EXISTS knowledge_tags (
    record_id TEXT NOT NULL,
    tag TEXT NOT NULL,
    PRIMARY KEY (record_id, tag),
    FOREIGN KEY (record_id) REFERENCES knowledge_records(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tags_tag ON knowledge_tags(tag);
CREATE INDEX IF NOT EXISTS idx_tags_record ON knowledge_tags(record_id);

-- 4. Knowledge Aliases Table (Multilingual & phonetic aliases: English, Hindi, Hinglish)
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

-- 5. Synchronization Conflicts Table (Conflict ledger for hybrid sync engine)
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

-- 6. API Keys Table (Multi-site caller authentication, scoping, and rate limiting)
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

-- 7. Request Logs Table (Non-sensitive telemetry & operational audit trail)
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
