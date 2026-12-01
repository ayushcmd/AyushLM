-- Migration: 0005_three_provider_quotas.sql
-- Description: Additive quota & configuration extensions for three-provider architecture
--              (Gemini 3.8 Flash, Groq GPT-OSS 120B, Cloudflare Workers AI GLM 4.7 Flash).
--              Preserves all existing records and defaults unauthorized public sharing to disabled.

PRAGMA foreign_keys = ON;

ALTER TABLE provider_usage_counters ADD COLUMN neurons_used REAL NOT NULL DEFAULT 0;

ALTER TABLE inference_settings ADD COLUMN gemini_enabled INTEGER NOT NULL DEFAULT 1 CHECK (gemini_enabled IN (0, 1));
ALTER TABLE inference_settings ADD COLUMN gemini_allow_public_knowledge INTEGER NOT NULL DEFAULT 0 CHECK (gemini_allow_public_knowledge IN (0, 1));
ALTER TABLE inference_settings ADD COLUMN workers_ai_enabled INTEGER NOT NULL DEFAULT 1 CHECK (workers_ai_enabled IN (0, 1));
ALTER TABLE inference_settings ADD COLUMN workers_ai_allow_public_knowledge INTEGER NOT NULL DEFAULT 0 CHECK (workers_ai_allow_public_knowledge IN (0, 1));
ALTER TABLE inference_settings ADD COLUMN workers_ai_daily_neuron_limit INTEGER NOT NULL DEFAULT 10000;

UPDATE inference_settings
SET routing_mode = 'auto',
    groq_model = 'openai/gpt-oss-120b',
    groq_advanced_model = 'openai/gpt-oss-120b',
    updated_at = datetime('now')
WHERE id = 'default';
