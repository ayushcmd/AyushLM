# 40 — Free-Tier Service Limits, Cost Control & Capacity Plan

> **Date:** 2026-11-25  
> **Monthly Operating Cost Target & Actual Spend:** `$0.00 / month`  

---

## 1. Platform Free-Tier Quotas & Guardrails

| Provider / Service | Published Free-Tier Bounds | AyushLM Production Guardrail |
| :--- | :--- | :--- |
| **Cloudflare Workers Free** | `100,000` req/day, **`10 ms` CPU time/req**, `128 MB` RAM | Heavy network waits (D1/Groq) do not count toward CPU ms; PBKDF2 verified `<10ms` CPU |
| **Cloudflare Pages Free** | Unlimited static bandwidth/requests, `500` builds/month | Functions share Workers Free invocation quota only on `/api/*` |
| **Cloudflare D1 Free** | `5,000,000` rows read/day, `100,000` rows written/day, `5 GB` total storage (`ayushlm-production`: `0.72 MB`) | Indexed SQL (`idx_tags_tag`, `idx_aliases_alias`) keeps queries to tens/hundreds of rows read |
| **Groq Free (`openai/gpt-oss-20b`)** | `30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD`, `131k` ctx | D1 `provider_usage_counters` reserves budget atomically at `90%` safe threshold (`27 RPM / 900 RPD / 180k TPD`) |
| **Groq Free (`openai/gpt-oss-120b`)** | `30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD` | Reserved selectively for complex comparisons/architecture & single-hop fallback |

## 2. Deterministic Token Savings

Because Routes **A** (identity/safety), **B** (direct D1 extractions & 38-project catalog inventory), and **E** (helpful uncertainty) execute purely inside Hono + D1 without contacting Groq, typical portfolio visits consume **zero** Groq tokens for factual/project navigation, stretching `1,000 RPD` across hundreds of visitors.
