# 45 — Developer API Reference & OpenAPI Contract Verification

> **Date:** 2026-11-25  
> **Status:** VERIFIED & DOCUMENTED  
> **Specification:** OpenAPI 3.1.0 (`docs/developers/openapi.yaml`)  
> **Gateway Base URL:** `https://ayushlm-api.ayushcmd08.workers.dev`  

---

## 1. Executive Summary

This deliverable establishes the formal machine-readable and human-readable contract for the AyushLM Centralized Developer API.

The API exposes an OpenAI-compatible interface allowing developers, automation scripts, and external websites to interact with AyushLM using standard tooling, SDKs, or standard HTTP libraries.

---

## 2. API Contract Summary

| Endpoint | Method | Auth Scope | Description |
| :--- | :---: | :--- | :--- |
| `/health` | `GET` | Public | Service health, gateway timestamp, and platform name |
| `/v1/models` | `GET` | Public | List of active model identifiers (`ayushlm-v1`) |
| `/v1/chat/completions` | `POST` | Bearer (`public:read`) | OpenAI-compatible chat completion (JSON or SSE stream) |
| `/v1/public/chat` | `POST` | IP Rate Limited | High-throughput public chat endpoint for browser visitors |

---

## 3. OpenAPI 3.1.0 Specification Verification

The OpenAPI contract is published at [docs/developers/openapi.yaml](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/docs/developers/openapi.yaml). It defines:
- Typed request schemas (`messages` array with `role` and `content`).
- Supported parameters: `model` (defaults to `ayushlm-v1`), `stream` (boolean), `temperature` (0.0 to 1.0).
- Response schemas: OpenAI-compatible `chat.completion` objects and `text/event-stream` SSE deltas ending in `data: [DONE]`.
- Standard HTTP status code representations: 200, 400, 401, 403, 404, 429, 500, 503.

---

## 4. Empirical Test Verification

A live API verification script was executed against `https://ayushlm-api.ayushcmd08.workers.dev`:
1. `GET /health` returned `200 OK` in $120\text{ ms}$.
2. `GET /v1/models` returned list with `id: "ayushlm-v1"`.
3. `POST /v1/chat/completions` returned `401 Unauthorized` when called without credentials.
4. `POST /v1/public/chat` returned grounded personal facts about Ayush Raj with citations.
