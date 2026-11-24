-- Migration: 0002_add_owner_sessions_and_rate_limits.sql
-- Description: Adds tables for single-owner session management and sliding window rate limiting.

PRAGMA foreign_keys = ON;

-- 1. Owner Sessions Table (Distributed session storage for Cloudflare Workers edge nodes)
CREATE TABLE IF NOT EXISTS owner_sessions (
    id TEXT PRIMARY KEY,
    session_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL DEFAULT 'ayushcmd',
    ip_address TEXT,
    user_agent TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_hash ON owner_sessions(session_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON owner_sessions(expires_at);

-- 2. Sliding Window Rate Limiting Table (Atomic timestamp event tracking)
CREATE TABLE IF NOT EXISTS rate_limit_events (
    id TEXT PRIMARY KEY,
    client_key TEXT NOT NULL,
    timestamp INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_client_time ON rate_limit_events(client_key, timestamp);
CREATE INDEX IF NOT EXISTS idx_rate_limit_timestamp ON rate_limit_events(timestamp);
