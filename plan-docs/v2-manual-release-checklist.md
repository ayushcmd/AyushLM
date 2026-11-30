# AyushLM v2.0.0 — Manual Owner Release Checklist

1. **Merge Pull Requests in Order:**
   - Review and merge **PR #22** (`feat/v2.0-live-voice` → `main`) after confirming CI passes.
   - Review and merge the **Phase 3 PR** (`feat/v2.0-final-release` → `main`) after confirming CI passes.
2. **Controlled Production Deployment (from clean `main`):**
   - Gateway Worker: `cd apps/gateway && npx wrangler deploy --env production`
   - Pages SPA + Functions: `npm run pages:deploy` (enforces `apps/web` working directory so `functions/api/[[path]].ts` is bundled!)
   - Production Secrets (`wrangler secret put ... --env production`): Keep `VOICE_ENABLED="false"` until you verify production WebSocket upgrades and Live API quotas, or set `VOICE_ENABLED="true"`, `GEMINI_LIVE_FREE_TIER_VERIFIED="true"`, `VOICE_ALLOW_PUBLIC_KNOWLEDGE="true"` when ready.
3. **Production Acceptance Checks:**
   - Verify `https://ayushlm.pages.dev`, `/api/health`, `/studio`, public text chat, and same-origin WebSocket `/api/v1/voice/ws` upgrade.
4. **Manual GitHub Release Publication:**
   - Tag `main` at the verified merge commit:
     `git tag -a v2.0.0 -m "AyushLM v2.0.0 — Unified Intelligence & Live Voice"`
     `git push origin v2.0.0`
   - Open GitHub → **Releases → Draft a new release**:
     - **Tag:** `v2.0.0`
     - **Title:** `AyushLM v2.0.0 — Unified Intelligence & Live Voice`
     - **Description:** Copy contents of `RELEASE_NOTES_v2.0.0.md`
     - **Latest release:** Checked
     - **Source archives:** Use GitHub's automatic `.zip` / `.tar.gz` archives.
5. **Close Issue #10 & Set Visibility:**
   - Close Issue #10 only after `v2.0.0` is published.
   - Switch repository visibility to Public in GitHub Settings when ready.
