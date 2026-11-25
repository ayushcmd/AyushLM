# 47 — Production Operations, Monitoring & Incident Response Runbook

> **Date:** 2026-11-25  
> **Status:** APPROVED & OPERATIONAL  
> **Milestone:** Phase 7 Release Readiness  
> **Applies to:** `https://ayushlm.pages.dev`, `https://ayushlm-api.ayushcmd08.workers.dev`, Cloudflare D1 `ayushlm-production`  

---

## 1. Production Health Probing & Monitoring

### Standard Health Endpoints:
| Endpoint | Host | Expected Response | Monitored Capabilities |
| :--- | :--- | :--- | :--- |
| `GET /health` | `ayushlm-api.workers.dev` | `200 OK` `{"status":"ok",...}` | Worker execution, D1 connectivity |
| `GET /api/health` | `ayushlm.pages.dev` | `200 OK` `{"status":"ok",...}` | Pages Functions edge proxy + Worker Service Binding |
| `GET /v1/models` | `ayushlm-api.workers.dev` | `200 OK` `{"data":[...]}` | Routing configuration, active providers |

### Automated Synthetic Check (cURL / PowerShell):
```bash
curl -f -s https://ayushlm.pages.dev/api/health | jq .
```
Expected output:
```json
{
  "status": "ok",
  "service": "ayushlm-gateway",
  "version": "1.0.0",
  "environment": "production"
}
```

---

## 2. Standard Operational HTTP Status Codes & Runbooks

| Status Code | Meaning in AyushLM | Root Cause | Operator Runbook |
| :---: | :--- | :--- | :--- |
| **`400`** | Bad Request | Malformed JSON, missing query, schema validation failure. | Inspect client request body. Verify JSON syntax and parameters. |
| **`401`** | Unauthorized | Invalid owner password, missing/invalid Bearer API key. | Confirm valid credentials. Ensure API key prefix `aylm_` is intact. |
| **`403`** | Forbidden | Insufficient scope (e.g. attempting private read with public key) or Cloudflare WAF block on bare bot user agents. | Check API key permissions in Studio. Set descriptive `User-Agent`. |
| **`405`** | Method Not Allowed | Pages Functions proxy missing or deploying static SPA without edge functions. | Redeploy Pages strictly from `apps/web` (`npm run deploy:pages`). |
| **`429`** | Too Many Requests | Rate limit threshold breached (Public IP: 20/min, API key: 60/min, Owner: 120/min, or Groq TPM/RPM limit). | Inspect `Retry-After` header. Backoff client requests exponentially. |
| **`500`** | Internal Server Error | Unhandled exception in Worker or D1 execution failure. | Check Cloudflare Worker real-time logs via `wrangler tail ayushlm-api`. |
| **`502` / `503`** | Bad Gateway / Unavailable | Upstream Groq Cloud service disruption. | AyushLM automatically falls back to deterministic D1 extraction. Monitor `status.groq.com`. |

---

## 3. Quota & Free-Tier Capacity Management

AyushLM V1.0 operates under strict Cloudflare and Groq Free-Tier quotas ($0.00/month):

```text
Cloudflare Workers Free Tier:
├── Daily Requests: 100,000 requests / day (AyushLM avg: ~500–2,000 / day) -> 98% Headroom
├── Worker CPU Time: 10 ms / request (PBKDF2 uses Web Crypto off-CPU; RAG < 5 ms) -> Safe
└── Bandwidth: Unlimited

Cloudflare D1 Free Tier:
├── Storage: 5 GB (ayushlm-production uses 0.72 MB) -> 99.98% Headroom
├── Row Reads: 5,000,000 / month (AyushLM: ~15,000 / month) -> 99.7% Headroom
└── Row Writes: 100,000 / month (AyushLM: ~200 / month) -> 99.8% Headroom

Groq Free Tier (GPT-OSS 20B / 120B):
├── Requests Per Minute (RPM): 30 RPM
├── Requests Per Day (RPD): 14,400 RPD
└── Tokens Per Minute (TPM): 6,000 to 30,000 TPM
```

### Proactive Quota Protection:
1. **Sliding-Window Rate Limiting:** Enforced at the Edge Worker via `apps/gateway/src/middleware/rateLimit.ts` before requests can hit D1 or Groq.
2. **Deterministic Fast-Paths:** Greetings, identity questions, and direct factual lookups bypass Groq entirely ($0$ Groq tokens consumed, $<25\text{ ms}$ response).
3. **Response Caching & Context Budgeting:** Maximum RAG context is capped at 1,200 tokens to preserve TPM quotas.

---

## 4. Emergency Incident Response Procedures

### Incident 1: Compromised Owner Password
1. **Immediate Invalidation:**
   Execute emergency password rotation:
   ```bash
   node scripts/setup_owner_password.cjs
   ```
   This derives a new PBKDF2 hash, uploads new `OWNER_PASSWORD_SALT` and `OWNER_PASSWORD_HASH` to Cloudflare Secrets, and purges all active sessions from `owner_sessions`.
2. **Verify Invalidation:**
   Confirm old browser cookies receive `401 Unauthorized`.

### Incident 2: Compromised Developer API Key
1. **Immediate Revocation:**
   - Log into `https://ayushlm.pages.dev/studio` -> **API Keys**.
   - Click **Revoke** on the compromised key.
   - Revocation takes effect immediately across all Cloudflare edge regions.
2. **Key Audit:**
   - Check **Telemetry & Logs** in Studio to inspect unauthorized requests made by the key.

### Incident 3: Groq Outage or Cloud Disruption
1. AyushLM's hybrid architecture automatically engages **Deterministic D1 Summary Mode**:
   - Queries about Ayush Raj continue to be served directly from Cloudflare D1 knowledge records.
   - The user receives verified factual data accompanied by a transparent runtime notice.
   - Zero hard crashes or unhandled 500 errors.

---

## 5. Contact & Escalation

- **Platform Architect & Owner:** Ayush Raj (`ayushcmd`)
- **Emergency Contact:** `ayush_24a12res897@iitp.ac.in`
- **Issue Tracking:** https://github.com/ayushcmd/AyushLM/issues
