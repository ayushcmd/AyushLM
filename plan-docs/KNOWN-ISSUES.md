# Known Issues & Technical Discrepancies

This document tracks unresolved edge cases, upstream bugs, runtime discrepancies, and transient behaviors observed in the AyushLM project.

---

## 1. Active Issues

### ISSUE-001: Nominal 0.6B vs Installed 751.63M Parameter Discrepancy
- **Observed Behavior:** `ollama show qwen3:0.6b` and `/api/tags` report `parameters: 751.63M` rather than ~600M.
- **Root Cause Analysis:** In the Qwen3 architecture, the token vocabulary size is large (~151,643 tokens) and the embedding dimension is 1024. The token embedding table alone consumes $151,643 \times 1,024 \approx 155\text{ million}$ parameters. Adding non-embedding attention and feed-forward layers (~596M) results in ~751M total parameters.
- **Resolution / Status:** Documented in `study-lm/03-llm-fundamentals.md`. No functional defect; working as designed.

### ISSUE-002: Ollama Interactive CLI `/no_think` Suffix Behavior
- **Observed Behavior:** During baseline Experiment 3, entering `/no_think` inside `ollama run qwen3:0.6b` did not suppress the displayed `<think>...</think>` output block.
- **Root Cause Analysis:** In Ollama 0.40.x, prompt suffix directives can be overridden by model template defaults when `thinking.default` is set to `true`. Programmatic API calls using the JSON payload field `"think": false` or stripping thinking blocks at the gateway level provide deterministic control.
- **Resolution / Status:** Will be verified and enforced programmatically in Phase 1 via `labs/chat.py` and the Hono gateway provider.

### ISSUE-003: Windows PATH Reloading in Non-Interactive Shells
- **Observed Behavior:** In freshly spawned sub-processes or certain PowerShell sessions, `ollama` is not discovered on PATH if the user environment variables were updated after the parent process launched.
- **Mitigation:** Use the fully qualified binary path `C:\Users\ASUS\AppData\Local\Programs\Ollama\ollama.exe` or alias in local development scripts.
