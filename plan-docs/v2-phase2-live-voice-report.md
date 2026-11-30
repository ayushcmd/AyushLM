# AyushLM V2.0 — Phase 2 Live Voice Completion Report

**Date:** 2026-11-30  
**Branch:** `feat/v2.0-live-voice` (based on `main` `da4dbdb`)  
**Tracking Issue:** [#10](https://github.com/ayushcmd/AyushLM/issues/10)  
**Status:** `PHASE 2 IMPLEMENTED — LIVE VOICE ACCEPTANCE PENDING` (physical microphone/device acceptance & owner activation approval)

## 1. Selected Model & Account Verification

- **Model ID:** `gemini-3.8-live` (`models/gemini-3.8-live`, Display Name: `Gemini 3.8 Live`)
- **Account Eligibility:** Verified `HTTP 200` on `GET /v1beta/models/gemini-3.8-live` using existing `GEMINI_API_KEY`. Supported method: `bidiGenerateContent`. Token limits: `131,072` input / `65,536` output.
- **Free Tier & Quotas:** Gemini Live (`gemini-3.8-live`) is Free of charge on the Gemini API Free Tier (`Used to improve our products: Yes`). Live API rate limits are not exposed via a billing API; owner should verify project-specific Live API limits in Google AI Studio (`https://aistudio.google.com/rate-limit`).
- **Audio Specifications:** Input 16-bit PCM little-endian at `16 kHz` (`audio/pcm;rate=16000`); output 16-bit PCM little-endian at `24 kHz` (`audio/pcm;rate=24000`); native barge-in (`serverContent.interrupted`) and function calling (`lookup_public_knowledge`) supported.

## 2. Architecture & Privacy Boundaries

- **Server-Mediated WebSocket (`GET /v1/voice/ws`):** The Cloudflare Worker upgrades the browser connection (`WebSocketPair`) and opens an outbound WebSocket to Gemini Live (`BidiGenerateContent`).
- **Why Server-Mediated:** Permanent `GEMINI_API_KEY` remains strictly server-side; REST `v1beta/auth_tokens` rejected `liveConnectConstraints` (`HTTP 400`). The Worker locks `model`, `systemInstruction`, and `tools` on setup, executes `lookup_public_knowledge` directly against D1 `visibility = 'public'` records, and enforces session timers (`300s` max, `30s` idle) and concurrency (`1` per visitor).
- **Voice-Specific Privacy Isolation:** Controlled via `VOICE_ALLOW_PUBLIC_KNOWLEDGE`, completely separate from Phase 1 `GEMINI_ALLOW_PUBLIC_KNOWLEDGE`. `VOICE_ALLOW_PRIVATE_DATA` is unconditionally forced `false`. Visitors see an explicit audio-processing disclosure before activating their microphone.
- **Zero Persistent Audio/Transcripts:** Raw microphone audio, generated audio, and captions are never persisted to D1, IndexedDB, or `localStorage`.

## 3. Configuration Variables

- `VOICE_ENABLED` (default `false` in `.env.example` and `.dev.vars`)
- `VOICE_PROVIDER=gemini`, `GEMINI_LIVE_MODEL=gemini-3.8-live`, `VOICE_KNOWLEDGE_ONLY=true`
- `VOICE_ALLOW_PUBLIC_KNOWLEDGE=false` (example) / `true` (owner-authorized local voice)
- `VOICE_ALLOW_PRIVATE_DATA=false` (forced `false`)
- `VOICE_MAX_SESSION_SECONDS=300`, `VOICE_IDLE_TIMEOUT_SECONDS=30`, `VOICE_MAX_CONCURRENT_SESSIONS_PER_VISITOR=1`
- `GEMINI_LIVE_MAX_RPM=6`, `GEMINI_LIVE_MAX_RPD=100`, `GEMINI_LIVE_MAX_TPM=100000`, `GEMINI_LIVE_MAX_TPD=100000`

## 4. Verification & Measurements

- **Live WebSocket E2E (`v2-phase2-live-voice-verification.json`):**
  - `setupLatencyMs`: `1,419 ms`
  - Turn 1 (English education + `lookup_public_knowledge`): `1,250 ms` first audio (`23` chunks, `356,642` bytes)
  - Turn 2 (Follow-up projects): `581 ms` first audio (`21` chunks, `360,962` bytes)
  - Turn 3 (Hinglish skills + `lookup_public_knowledge`): `1,456 ms` first audio (`36` chunks, `586,082` bytes)
  - Turn 4 (Barge-in interruption): `interruptionObserved: true`, `interruptionLatencyMs: 142 ms`
- **Automated Tests:** Gateway `101/101` (9 new voice tests), Web `27/27` (3 new voice UI tests), Python `15/15` = **`143/143`** passed. Both TypeScript checks and production Vite build passed.
- **Visual Evidence:** 9 Playwright screenshots captured in `plan-docs/screenshots/v2-phase2/` (`01` through `09`).
- **Known Limitations:** Physical microphone/speaker hardware testing on desktop and mobile devices requires owner local acceptance; in-memory visitor concurrency tracking is per-isolate (no new D1 migration added in Phase 2).
