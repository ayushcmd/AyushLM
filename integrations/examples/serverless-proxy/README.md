# AyushLM Serverless Edge Proxy Example

> Pattern for static websites (e.g., Hugo, Astro, Jekyll, Gatsby, plain HTML/CSS/JS) to host the AyushLM Chat Widget without exposing API keys.

---

## 1. How It Works

```text
Visitor's Browser (Portfolio Website)
        │
   POST /api/chat  (No API keys in browser JavaScript)
        ▼
Serverless Proxy (Cloudflare Worker / Vercel Edge Function / Netlify)
        │
        ├─ Attaches server-side secret: AYUSHLM_API_KEY
        │
        ▼
AyushLM Centralized Gateway (https://ayushlm-api.ayushcmd08.workers.dev)
        │
        ├─ Authorizes `public:read` scope
        ├─ Retrieves grounded facts from Cloudflare D1
        ├─ Generates response via Groq
        │
        ▼
Real-time SSE token stream piped back to browser widget
```

---

## 2. Deploying to Cloudflare Workers

1. Create a `wrangler.toml`:
   ```toml
   name = "portfolio-chat-proxy"
   main = "worker.ts"
   compatibility_date = "2024-11-01"

   [vars]
   ALLOWED_ORIGIN = "https://your-portfolio-domain.com"
   ```
2. Upload the secret:
   ```powershell
   npx wrangler secret put AYUSHLM_API_KEY
   ```
3. Deploy:
   ```powershell
   npx wrangler deploy
   ```
