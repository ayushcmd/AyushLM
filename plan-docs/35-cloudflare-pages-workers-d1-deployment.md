# 35 — Cloudflare Pages, Workers & D1 Production Deployment Record

> **Date:** 2026-11-25  
> **Account:** `Ayushcmd08@gmail.com's Account` (`3b5a0a1af1cd214375d1752ea15cec76`)  

---

## 1. Deployed Production Resources

| Component | Cloudflare Service | Resource / Identifier | Live Endpoint / Binding | Region / Plan |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend + Proxy** | Cloudflare Pages | `ayushlm` (Functions bundled) | `https://ayushlm.pages.dev` | Global Edge / Free |
| **API Gateway** | Cloudflare Workers | `ayushlm-api` (`d8ccb7d9-26bb-42c3-b57f-77677ccb07b7`) | `https://ayushlm-api.ayushcmd08.workers.dev` | Global Edge / Free (`10ms` startup) |
| **Database** | Cloudflare D1 | `ayushlm-production` (`a6242e92-afa1-4255-9e71-4b3f56e404c5`) | Binding `DB` (`[env.production]`) | APAC (`SIN` primary) / Free |
| **Same-Origin Proxy** | Service Binding | `AYUSHLM_API` -> `ayushlm-api` | `apps/web/functions/api/[[path]].ts` | Internal Cloudflare IPC |

## 2. Deployment Commands & Artifacts

1. **D1 Database Creation:** `npx wrangler d1 create ayushlm-production`
2. **Schema Migrations (`0001`–`0004`):** `npx wrangler d1 migrations apply ayushlm-production --remote --env production --config apps/gateway/wrangler.toml`
3. **Worker Deployment:** `npx wrangler deploy --env production --config apps/gateway/wrangler.toml` (`497.02 KiB` upload / `106.78 KiB` gzip; `Worker Startup Time: 10 ms`)
4. **Frontend Build & Pages Deployment:**
   - `npm run build --workspace=apps/web` (`367.01 kB` JS / `101.12 kB` gzip; `29.33 kB` CSS)
   - `npx wrangler pages deploy dist --project-name ayushlm --branch main` (uploads 7 static assets + compiled `functions/api/[[path]].ts`)

## 3. SPA Routing & Same-Origin Architecture

Cloudflare Pages serves SPA subpaths (`/studio`, `/studio/system`, etc.) via automatic fallback to `index.html` (no `404.html` conflict), while `functions/api/[[path]].ts` intercepts `/api/*` requests strictly on `/health`, `/auth/*`, and `/v1/*` and forwards them over the zero-egress `AYUSHLM_API` Service Binding.
