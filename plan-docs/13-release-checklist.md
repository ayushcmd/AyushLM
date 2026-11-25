# 13 — Production Release Checklist (v1.0.0)

## 1. Pre-Release Verification Gates

### Security & Privacy Audit
- [x] No plaintext secrets or API keys in Git repository or `.env` templates.
- [x] Comprehensive `.gitignore` verified (`git ls-files` clean).
- [x] SQL queries enforce `WHERE visibility = 'public'` for public API tokens; private records never leave D1 to Groq (`canary` verified).
- [x] Rate limits and quotas active on all gateway endpoints.
- [x] Input validation and schema bounds active on chat & admin endpoints.

### Model Truthfulness & Evaluation
- [x] Multi-suite production evaluations verified (`18/18` live `evaluate_phase5b.py` on `https://ayushlm.pages.dev/api`; historical `60/60` Suite B, `24/24` Suite D preserved).
- [x] Abstention and Helpful Uncertainty verified on missing personal facts.
- [x] Adversarial prompt injection attacks tested and defended deterministically.
- [x] Bilingual / Hinglish comprehension verified.

### Infrastructure & Operations
- [x] ~~Cloud Run container builds / GCP budget~~ *Superseded cleanly for V1.0 by Groq-only Cloudflare Free architecture (ADR-024, ADR-027).*
- [x] Remote Cloudflare D1 (`ayushlm-production`) migrations `0001–0004` applied and idempotent sync verified (`99` records).
- [x] Cloudflare Pages frontend (`https://ayushlm.pages.dev`) connects cleanly to Worker (`ayushlm-api`) via Service Binding `/api/*` proxy.
- [x] Owner Studio password setup & rotation procedure documented (`36-production-environment-and-secret-management.md`).

### Documentation & Tracking
- [ ] `README.md` updated with architecture and quickstart commands.
- [ ] `CHANGELOG.md` updated with all v1.0.0 deliverables.
- [ ] `plan-docs/PROGRESS.md` reflects 100% completion of V1.0 tasks.
- [ ] `study-lm/` chapters updated for all technologies utilized.

---

## 2. Release & Tagging Execution
1. Verify git working directory clean (`git status`).
2. Merge final feature branch into `main` via PR after review.
3. Tag release commit:
   ```powershell
   git tag -a v1.0.0 -m "release: AyushLM V1.0.0 production launch"
   git push origin v1.0.0
   ```
4. Publish GitHub Release with changelog notes and container image digest.
