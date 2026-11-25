-- Migration: 0004_groq_only_production_policy.sql
-- Description: Aligns runtime inference_settings defaults with Phase 6 Groq-only production architecture
--              (disables active Ollama/Qwen local inference dependency and activates owner-approved
--               public personal knowledge processing on Groq while keeping private data locked).

PRAGMA foreign_keys = ON;

ALTER TABLE inference_settings ADD COLUMN ollama_enabled INTEGER NOT NULL DEFAULT 0 CHECK (ollama_enabled IN (0, 1));

UPDATE inference_settings
SET routing_mode = 'prefer_groq',
    fallback_enabled = 1,
    allow_public_knowledge_external = 1,
    allow_private_external = 0,
    groq_enabled = 1,
    ollama_enabled = 0,
    groq_model = 'openai/gpt-oss-20b',
    groq_advanced_model = 'openai/gpt-oss-120b',
    updated_at = datetime('now')
WHERE id = 'default';
