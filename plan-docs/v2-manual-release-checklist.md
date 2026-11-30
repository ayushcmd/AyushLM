# AyushLM v2.0.0 — Manual Owner Release Checklist

1. **Pull Requests & Production Deployment:**
   - **PR #21–#26** are merged into `main` (`638ab59`); final identity/layout source is `fe2dfb0` and post-merge CI passed.
   - **Gateway Worker (`ayushlm-api`):** Deployed Version ID `add1af1c-538b-4044-b26b-446e338e532c` with approved V2 provider/voice flags and existing secrets.
   - **Cloudflare Pages (`ayushlm`):** Deployed ID `b6c5318f-4ec0-42b1-ad72-19e17e52b168` at `https://ayushlm.pages.dev`, Functions bundle included.
   - **Immediate rollback targets:** Worker `63496e65-5ae9-4a98-a87d-98d251333f30`; Pages `4360a1bc-c56c-4154-8e93-9693529b72d1`.
2. **Owner Acceptance Before Publication:**
   - Review `plan-docs/v2-final-production-acceptance.md` and the proposed automatic CI/CD runbook. Configure the GitHub `production` environment and Cloudflare deployment credentials before merging the CI/CD PR; its merge is expected to trigger the first automatic deployment after main CI passes.
   - Verify a real owner-authenticated `/studio` session, including long tables and narrow viewports.
   - Perform physical microphone/speaker and mobile checks on `https://ayushlm.pages.dev`.
3. **Manual GitHub Release Publication:**
   - Tag `main` at the verified merge commit:
     `git tag -a v2.0.0 -m "AyushLM v2.0.0 — Unified Intelligence & Live Voice"`
     `git push origin v2.0.0`
   - Open GitHub → **Releases → Draft a new release**:
     - **Tag:** `v2.0.0`
     - **Title:** `AyushLM v2.0.0 — Unified Intelligence & Live Voice`
     - **Description:** Copy contents of `RELEASE_NOTES_v2.0.0.md`
     - **Latest release:** Checked
     - **Source archives:** Use GitHub's automatic `.zip` / `.tar.gz` archives.
4. **Close Issue #10:**
   - Close Issue #10 only after `v2.0.0` is published.


## Final identity and layout correction — deployed

A focused correction changes deterministic AyushLM identity in English, Hindi and Hinglish, handles explicit V2.0.0 version/model questions, and removes obsolete V1.0 persona text from active prompts. The `ayushlm-v1` developer API identifier remains stable. Voice availability in deterministic introductions follows the `VOICE_ENABLED` binding. The chat header correction from PR #24 is present on the latest main.

The shared Live Voice stage scrolls vertically with a sticky control bar and an orb sized to viewport height. Studio uses a constrained `100dvh` shell with independent main/sidebar scrolling. The rounded composer receives the visible focus ring; dialog content scrolls inside a `100dvh` limit. Settings reports v2.0.0. No voice protocol or database changes are included.

Local gateway tests: 110/110; web tests: 28/28; Python: 15/15, total 153/153. Both TypeScript checks and Vite production build passed. Chromium emulation covered 11 desktop/tablet/mobile/landscape sizes; initial voice heading, Back to Chat and Start Voice Session remained reachable with no horizontal overflow or page errors. `npm audit --omit=dev --audit-level=high` found zero vulnerabilities. This matrix does not replace authenticated Studio or physical-device microphone acceptance.

PR #25 was owner-merged at `fe2dfb0` and Worker/Pages were redeployed. Live production identity, voice scrolling, composer, settings and preview-auth Studio checks passed. The official release and Issue #10 closure remain pending real owner Studio, physical-device and manual publication steps.
