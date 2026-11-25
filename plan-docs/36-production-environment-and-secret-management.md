# 36 — Production Environment Variables & Secrets Architecture

> **Date:** 2026-11-25  
> **Security Rule:** Zero secrets exist in git, `wrangler.toml`, `dist/`, or documentation.  

---

## 1. Non-Secret `[env.production.vars]` in `apps/gateway/wrangler.toml`

| Variable | Value | Purpose |
| :--- | :--- | :--- |
| `ENVIRONMENT` | `"production"` | Enforces fail-closed auth, HTTPS cookie `Secure` flag, strict CORS |
| `OLLAMA_ENABLED` | `"false"` | Disables `OllamaProvider` registration and all localhost HTTP pings |
| `GROQ_ENABLED` | `"true"` | Activates `GroqInferenceProvider` |
| `GROQ_MODEL` | `"openai/gpt-oss-20b"` | Primary Groq model for general & standard public RAG |
| `GROQ_ADVANCED_MODEL` | `"openai/gpt-oss-120b"` | Selective complex reasoning & alternate single-hop fallback model |
| `GROQ_ALLOW_PUBLIC_KNOWLEDGE` | `"true"` | Owner-approved relevant excerpts from the 4 public datasets |
| `GROQ_ALLOW_PRIVATE_DATA` | `"false"` | Hard lock preventing private data on Groq |
| `INFERENCE_ROUTING` | `"groq_only"` | Maps runtime routing to Groq-only mode alongside deterministic routes |
| `ALLOWED_ORIGINS` | `"https://ayushlm.pages.dev"` | Explicit production CORS origin allowlist |

## 2. Encrypted Cloudflare Wrangler Secrets (`wrangler secret put --env production`)

- `GROQ_API_KEY`: Encrypted at rest inside Cloudflare Workers secrets runtime; read from `c.env.GROQ_API_KEY` solely inside gateway isolates.
- `OWNER_PASSWORD_SALT`: 16-byte CSPRNG hex salt used by `OwnerAuthService`.
- `OWNER_PASSWORD_HASH`: 64-byte (`128`-char hex) `PBKDF2-HMAC-SHA512` derived key (`100,000` iterations).

## 3. Owner Password Setup & Rotation Procedure

Whenever Ayush Raj sets or rotates the production Owner password:

```powershell
# Run the interactive, masked password setup tool
node scripts/setup_owner_password.cjs
```

The script:
1. Prompts for the password with masked terminal input (`*` characters).
2. Prompts for confirmation and checks equality.
3. Generates a 16-byte random salt and derives the 64-byte key using PBKDF2-HMAC-SHA512 (100,000 iterations).
4. Pipes `OWNER_PASSWORD_SALT` and `OWNER_PASSWORD_HASH` directly to Wrangler Secrets via `stdin` (never logged or exposed in process arguments).
5. Automatically purges `owner_sessions` and `rate_limit_events` in `ayushlm-production` remote D1.
6. Prints completion confirmation with zero plaintext secrets exposed.
