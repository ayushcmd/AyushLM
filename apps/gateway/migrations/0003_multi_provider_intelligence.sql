-- Migration: 0003_multi_provider_intelligence.sql
-- Description: Adds runtime multi-provider inference configuration, free-tier quota counters,
--              and privacy-preserving provider/route telemetry. Never stores prompts or responses.

PRAGMA foreign_keys = ON;

-- 1. Runtime Owner-Controlled Inference Settings (Singleton row)
CREATE TABLE IF NOT EXISTS inference_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    routing_mode TEXT NOT NULL DEFAULT 'auto' CHECK (routing_mode IN ('auto', 'prefer_qwen', 'prefer_groq', 'local_only')),
    fallback_enabled INTEGER NOT NULL DEFAULT 1 CHECK (fallback_enabled IN (0, 1)),
    allow_public_knowledge_external INTEGER NOT NULL DEFAULT 0 CHECK (allow_public_knowledge_external IN (0, 1)),
    allow_private_external INTEGER NOT NULL DEFAULT 0 CHECK (allow_private_external IN (0, 1)),
    groq_enabled INTEGER NOT NULL DEFAULT 1 CHECK (groq_enabled IN (0, 1)),
    groq_model TEXT NOT NULL DEFAULT 'openai/gpt-oss-20b',
    groq_advanced_model TEXT NOT NULL DEFAULT 'openai/gpt-oss-120b',
    groq_rpm_limit INTEGER NOT NULL DEFAULT 30,
    groq_rpd_limit INTEGER NOT NULL DEFAULT 1000,
    groq_tpm_limit INTEGER NOT NULL DEFAULT 8000,
    groq_tpd_limit INTEGER NOT NULL DEFAULT 200000,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO inference_settings (id) VALUES ('default');

-- 2. Atomic Provider Quota & Token Accounting Counters (per minute / day windows)
CREATE TABLE IF NOT EXISTS provider_usage_counters (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,
    model_id TEXT NOT NULL,
    window_type TEXT NOT NULL CHECK (window_type IN ('minute', 'day')),
    window_key TEXT NOT NULL,
    request_count INTEGER NOT NULL DEFAULT 0,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    rate_limit_hits INTEGER NOT NULL DEFAULT 0,
    fallback_count INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_provider_usage_lookup
    ON provider_usage_counters(provider_id, window_type, window_key);

-- 3. Privacy-Preserving Multi-Model Routing Telemetry (Zero prompt/response text stored)
CREATE TABLE IF NOT EXISTS inference_telemetry_events (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,
    foundation_model TEXT NOT NULL,
    route TEXT NOT NULL,
    policy_route TEXT NOT NULL,
    routing_reason TEXT NOT NULL,
    fallback_occurred INTEGER NOT NULL DEFAULT 0 CHECK (fallback_occurred IN (0, 1)),
    fallback_reason TEXT,
    deterministic_bypass INTEGER NOT NULL DEFAULT 0 CHECK (deterministic_bypass IN (0, 1)),
    latency_ms INTEGER NOT NULL DEFAULT 0,
    ttft_ms INTEGER,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    rate_limit_outcome TEXT NOT NULL DEFAULT 'ok',
    error_category TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_inference_telemetry_created
    ON inference_telemetry_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inference_telemetry_provider
    ON inference_telemetry_events(provider_id, created_at DESC);
