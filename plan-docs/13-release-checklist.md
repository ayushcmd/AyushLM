# 13 — Production Release Checklist (v1.0.0)

## 1. Pre-Release Verification Gates

### Security & Privacy Audit
- [ ] No plaintext secrets or API keys in Git repository or `.env` templates.
- [ ] Comprehensive `.gitignore` verified (`git status --ignored`).
- [ ] SQL queries enforce `WHERE visibility = 'public'` for public API tokens.
- [ ] Rate limits and quotas active on all gateway endpoints.
- [ ] Input validation rejecting oversized prompts (> 500 characters) and invalid schemas.

### Model Truthfulness & Evaluation
- [ ] Baseline evaluation suite (30 prompts) executed with >= 90% accuracy.
- [ ] Abstention on missing information verified (zero hallucinations on fake facts).
- [ ] Adversarial prompt injection attacks tested and resisted.
- [ ] Bilingual / Hinglish comprehension tested.

### Infrastructure & Operations
- [ ] Cloud Run container builds cleanly with verified GGUF checksums.
- [ ] Scale-to-zero verified (instances scale down to 0 after inactivity timeout).
- [ ] Cloudflare D1 migrations applied and verified in staging/production.
- [ ] Cloudflare Pages frontend connects seamlessly to Worker API gateway.
- [ ] GCP billing budget alerts active ($1.00 and $5.00 triggers).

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
