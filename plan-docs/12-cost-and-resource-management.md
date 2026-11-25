# 12 — Cost & Resource Management

## 1. Operating Budget Philosophy
AyushLM is engineered to achieve **$0.00 / month** baseline operating costs under typical personal use, leveraging generous free-tier allowances across Cloudflare and Google Cloud Platform.

---

## 2. Free-Tier Allowance Matrix

| Provider & Service | Free Tier Allowance | AyushLM Production Measured / Projected Usage | Cost |
| :--- | :--- | :--- | :--- |
| **Cloudflare Workers** | 100,000 req/day, 10 ms CPU/req | Gateway + `/api/*` API traffic | **$0.00** |
| **Cloudflare D1** | 5M rows read/day, 100k written/day, 5 GB | `0.72 MB` synced (`99` records, `699` tags, `1,160` aliases) | **$0.00** |
| **Cloudflare Pages** | Unlimited static bandwidth, 500 builds/mo | `ayushlm.pages.dev` (`367 kB` JS / `101 kB` gzip) | **$0.00** |
| **Groq Cloud Free** | 30 RPM, 1,000 RPD, 8,000 TPM, 200,000 TPD | Protected at `90%` safety caps (`900` RPD, `180k` TPD) | **$0.00** |
| **Google Cloud Run** | *Discontinued for V1.0 (ADR-024)* | No GCP billing account required | **$0.00** |

---

## 3. Cost Safeguards & Anomaly Protection
1. **Scale-to-Zero (`min_instances = 0`):** Compute instances are terminated when inactive; zero charges during idle periods.
2. **Maximum Instance Hard Limit (`max_instances = 1`):** Cloud Run cannot auto-scale beyond 1 instance, eliminating massive traffic spike billing risk.
3. **Budget Alerts:** GCP billing alert configured at $1.00 and $5.00 thresholds with immediate email notification.
4. **Per-Key Rate Limits:** Default limit of 60 requests/minute per key prevents runaway client scripts.
5. **Context & Token Caps:** Maximum output capped at `144–216` tokens by route in `prompt.ts`, preventing looping generations.
6. **Hybrid LLM Bypass (Phase 5 & 5B):** Route A identity/security refusals, Route B live D1 extractors & project inventory, and Route E helpful uncertainty resolve `55%–64%` of live requests cleanly with zero inference spend.
7. **Free-Tier External Quotas (Phase 5B):** Groq remote requests enforce D1 `provider_usage_counters` headroom caps (`90%` of `30 RPM`, `1,000 RPD`, `8,000 TPM`, `200,000 TPD` = `900` safe requests/day, `180,000` safe tokens/day) with `paidUsageEnabled: false` preserving `$0.00` monthly operating expenditure (`29-rate-limit-quota-and-cost-management.md`).
