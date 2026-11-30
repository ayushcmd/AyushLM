# AyushLM v2.0.0 — Manual Owner Release Checklist

1. **Pull Requests & Production Deployment (Completed on `f68e079`):**
   - **PR #21**, **PR #22**, and **PR #23** are merged into `main` (`f68e079`).
   - **Gateway Worker (`ayushlm-api`):** Deployed Version ID `63496e65-5ae9-4a98-a87d-98d251333f30` (`VOICE_ENABLED=true`, `GEMINI_API_KEY` secret uploaded).
   - **Cloudflare Pages (`ayushlm`):** Deployed ID `4360a1bc` (`https://4360a1bc.ayushlm.pages.dev` / `https://ayushlm.pages.dev`, Functions bundle included).
   - **Rollback Targets (V1.5.0):** Worker `df2ad76f-7351-4a6b-87bd-46eb116c8156`, Pages `dde93570-432b-4476-9cb1-9bd32be96263`.
2. **Merge Docs PR & Verify Physical Device:**
   - Review and merge the `docs/v2.0-production-acceptance` PR (documentation-only; zero runtime changes vs `f68e079`).
   - Perform physical microphone/mobile checks on `https://ayushlm.pages.dev`.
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


## Final identity and layout correction — pending owner merge

A focused correction changes deterministic AyushLM identity in English, Hindi and Hinglish, handles explicit V2.0.0 version/model questions, and removes obsolete V1.0 persona text from active prompts. The `ayushlm-v1` developer API identifier remains stable. Voice availability in deterministic introductions follows the `VOICE_ENABLED` binding. The chat header correction from PR #24 is present on the latest main.

The shared Live Voice stage scrolls vertically with a sticky control bar and an orb sized to viewport height. Studio uses a constrained `100dvh` shell with independent main/sidebar scrolling. The rounded composer receives the visible focus ring; dialog content scrolls inside a `100dvh` limit. Settings reports v2.0.0. No voice protocol or database changes are included.

Local gateway tests: 110/110; web tests: 28/28; Python: 15/15, total 153/153. Both TypeScript checks and Vite production build passed. Chromium emulation covered 11 desktop/tablet/mobile/landscape sizes; initial voice heading, Back to Chat and Start Voice Session remained reachable with no horizontal overflow or page errors. `npm audit --omit=dev --audit-level=high` found zero vulnerabilities. This matrix does not replace authenticated Studio or physical-device microphone acceptance.

The corrective PR must be merged by the owner before any production redeployment. The official release and Issue #10 closure remain pending the staged production and owner acceptance steps.
