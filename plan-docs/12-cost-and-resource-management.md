# 12 — Cost & Resource Management

## 1. Operating Budget Philosophy
AyushLM is engineered to achieve **$0.00 / month** baseline operating costs under typical personal use, leveraging generous free-tier allowances across Cloudflare and Google Cloud Platform.

---

## 2. Free-Tier Allowance Matrix

| Provider & Service | Free Tier Allowance | AyushLM Projected Monthly Usage | Projected Cost |
| :--- | :--- | :--- | :--- |
| **Cloudflare Workers** | 100,000 requests / day | ~500 to 2,000 requests / month | **$0.00** |
| **Cloudflare D1** | 5M read units, 100k write units / month | ~10k reads, ~100 writes / month | **$0.00** |
| **Cloudflare Pages** | Unlimited static hosting & bandwidth | ~1 to 5 GB bandwidth / month | **$0.00** |
| **Google Cloud Run** | 2M requests/mo, 360,000 vCPU-sec, 180,000 GiB-sec | ~500 requests @ 3 sec = 1,500 vCPU-sec | **$0.00** |
| **Google Artifact Registry** | 0.5 GB-month free storage | ~600 MB container image | < **$0.05 / mo** |

---

## 3. Cost Safeguards & Anomaly Protection
1. **Scale-to-Zero (`min_instances = 0`):** Compute instances are terminated when inactive; zero charges during idle periods.
2. **Maximum Instance Hard Limit (`max_instances = 1`):** Cloud Run cannot auto-scale beyond 1 instance, eliminating massive traffic spike billing risk.
3. **Budget Alerts:** GCP billing alert configured at $1.00 and $5.00 thresholds with immediate email notification.
4. **Per-Key Rate Limits:** Default limit of 60 requests/minute per key prevents runaway client scripts.
5. **Context & Token Caps:** Maximum output capped at `144–216` tokens by route in `prompt.ts`, preventing looping generations.
6. **Hybrid LLM Bypass (Phase 5):** Route A identity/security refusals, Route B live D1 extractors, and Route D abstentions resolve `55.0%` of Suite B (`91.67%` of Suite D) queries at edge SQL latency (`~68–181 ms` mean) without touching billable LLM container CPU seconds.
