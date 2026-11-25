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

Whenever Ayush Raj wants to set or rotate the production Owner password securely:

```powershell
# 1. Generate salt + 100k PBKDF2-SHA512 hash locally in Node (never saved to disk)
node -e "const c=require('crypto'),r=require('readline').createInterface({input:process.stdin,output:process.stdout});r.question('Enter new Owner password: ',p=>{const s=c.randomBytes(16).toString('hex');const h=c.pbkdf2Sync(p,s,100000,64,'sha512').toString('hex');console.log('\nRun:\nnpx wrangler secret put OWNER_PASSWORD_SALT --env production --config apps/gateway/wrangler.toml\nSalt:',s,'\nnpx wrangler secret put OWNER_PASSWORD_HASH --env production --config apps/gateway/wrangler.toml\nHash:',h);r.close();});"
```

After updating both secrets, revoke prior D1 sessions with `DELETE FROM owner_sessions;` on `ayushlm-production`.
