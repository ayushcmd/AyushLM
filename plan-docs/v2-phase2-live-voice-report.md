# AyushLM V2.0 — Phase 2 Live Voice Completion Report

**Date:** 2026-11-30  
**Branch:** `feat/v2.0-live-voice` (based on `main` `da4dbdb`)  
**Pull Request:** [#22](https://github.com/ayushcmd/AyushLM/pull/22)  
**Tracking Issue:** [#10](https://github.com/ayushcmd/AyushLM/issues/10)  
**Status:** `PHASE 2 HARDENING COMPLETE — READY FOR OWNER VOICE ACCEPTANCE`

## 1. Selected Model & Owner-Confirmed Account Quotas

- **Exact Model ID:** `gemini-3.8-live` (`models/gemini-3.8-live`, Display Name: `Gemini 3.8 Live`)
- **Account Eligibility:** Verified `HTTP 200` on `GET /v1beta/models/gemini-3.8-live` (`bidiGenerateContent`, `131,072` input / `65,536` output token limits).
- **Owner-Confirmed Google AI Studio Dashboard Evidence (2026-11-30, Free Tier):**
  - **RPM:** Unlimited (displayed peak: `1`)
  - **Input TPM:** `65,000` (displayed usage: `51`)
  - **RPD:** Unlimited (displayed peak: `2`)
  - Daily token ceiling and concurrent session limit are not displayed on the dashboard.
- **Note:** Unlimited RPM/RPD on the dashboard does not imply unlimited audio, tokens, or concurrent connections.

## 2. Final Local Configuration & Effective Limits

```dotenv
VOICE_ENABLED=true
VOICE_PROVIDER=gemini
GEMINI_LIVE_MODEL=gemini-3.8-live
GEMINI_LIVE_FREE_TIER_VERIFIED=true
VOICE_KNOWLEDGE_ONLY=true
VOICE_ALLOW_PUBLIC_KNOWLEDGE=true
VOICE_ALLOW_PRIVATE_DATA=false
GEMINI_LIVE_MAX_RPM=6
GEMINI_LIVE_MAX_RPD=100
GEMINI_LIVE_MAX_TPM=50000
GEMINI_LIVE_MAX_TPD=100000
VOICE_MAX_SESSION_SECONDS=300
VOICE_IDLE_TIMEOUT_SECONDS=30
VOICE_MAX_CONCURRENT_SESSIONS_PER_VISITOR=1
VOICE_MAX_CONCURRENT_SESSIONS_GLOBAL=1
```

- **Effective Limits (after 10% safety headroom):** `5` RPM, `90` RPD, `45,000` TPM (safely below `65,000` input TPM), `90,000` TPD. Configuration overrides above approved ceilings are clamped in `resolveVoiceConfig()`.
- **Separate Live Eligibility:** Requires `GEMINI_LIVE_FREE_TIER_VERIFIED=true` independently of Phase 1 `GEMINI_FREE_TIER_VERIFIED`, plus approved model, valid key, and `VOICE_ALLOW_PUBLIC_KNOWLEDGE=true`. Safe templates (`.env.example`) remain disabled by default.

## 3. Hardened Concurrency, Budget & Lifecycle Controls

- **Shared D1 Concurrency Leases (`apps/gateway/src/voice/concurrency.ts`):** Reuses D1 `provider_usage_counters` (`provider_id = 'gemini_live_lock'`) with atomic conditional `UPDATE ... RETURNING id` for both global (`1` active) and per-visitor (`1` active) bounded leases (`90s` TTL, renewed on activity), session ownership (`model_id = sessionId`) to block stale releases, and fail-closed behavior if D1 is unavailable.
- **Ongoing Token & Audio Budget Enforcement:** Tracks cumulative `usageMetadata` without double-counting, reserves additional capacity across minute-window transitions and Pacific daily resets (`reserveAdditionalVoiceTokens`), and retains conservative reservations when usage is unknown.
- **Audio Throughput & Format Validation:** Validates strict base64, even-byte 16-bit PCM alignment, `<= 16,384` bytes/frame, `audio/pcm;rate=16000`, and a sliding 5-second ceiling of `240,000` bytes / `125` frames (`1.5x` real-time). Synthetic `text` injection is disabled on public sessions.
- **Meaningful 30s Inactivity Detection:** Server-side PCM16 RMS energy (`SPEECH_RMS_THRESHOLD = 0.012`) resets the 30s idle timer only on genuine speech (or Gemini `inputTranscription` / `toolCall` / `interrupted`). Continuous silent microphone streaming expires at 30s; `300s` max duration is independently enforced.
- **Visitor Disclosure:** Updated to explain Google Gemini Free Tier audio/context product-improvement terms before microphone activation.

## 4. Verification & Evidence

- **Local Gateway End-to-End (`plan-docs/evaluation/v2-phase2-gateway-e2e.json`):** Streamed real synthesized 16kHz PCM speech (`"Where does Ayush Raj study and what is his degree?"`) through local `wrangler dev` (`/v1/voice/ws`) -> `gemini-3.8-live` -> local D1 `lookup_public_knowledge` (`tool_status: searching -> done`) -> `23` 24kHz PCM audio chunks (`358,080` bytes), transcript: `"Ayush Raj studies at IIT Patna, where he is pursuing a four-year B.S. degree in Computer Science and Data Analytics."`, clean stop & lease reacquisition (`reacquiredAfterClose: true`).
- **Automated Tests:** Gateway `103/103` (11 hardened voice tests), Web `28/28` (4 voice UI/audio tests), Python `15/15` = **`146/146`** passed. Both TypeScript checks and production Vite build passed (`399.85 kB` JS / `110.87 kB` gzip).
- **Cloudflare Pages Proxy:** `apps/web/functions/api/[[path]].ts` preserves `101` WebSocket upgrades directly; remote Cloudflare production-path verification remains scheduled for Phase 3.
