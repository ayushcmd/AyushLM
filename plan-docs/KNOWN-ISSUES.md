# Known Issues & Technical Discrepancies

This document tracks unresolved edge cases, upstream bugs, runtime discrepancies, and transient behaviors observed in the AyushLM project.

---

## 1. Verified & Documented Architectural Observations

### ISSUE-001: Nominal 0.6B Tag vs Installed 751.63M Parameter Count
- **Observed Behavior:** `ollama show qwen3:0.6b` and `/api/show` report `parameter_size: 751.63M` (`general.parameter_count: 751,632,384`), whereas the model tag is `qwen3:0.6b`.
- **Root Cause & Verification:** Verified directly from GGUF metadata. The 28 decoder layers ($d=1024, d_{ff}=3072, H_q=16, H_{kv}=8$) account for $\approx 440.46\text{M}$ backbone parameters. The untied input embedding matrix ($151,936 \times 1024$) and language modeling output head ($151,936 \times 1024$) account for $\approx 311.17\text{M}$ parameters. $440.46\text{M} + 311.17\text{M} = 751.63\text{M}$.
- **Resolution / Status:** Verified against GGUF metadata and fully documented in `study-lm/03-llm-fundamentals/README.md`. Working as designed; the nominal tag represents the non-embedding backbone size class.

### ISSUE-002: Ollama Interactive CLI `/no_think` Suffix Behavior
- **Observed Behavior:** During baseline Experiment 3, entering `/no_think` inside `ollama run qwen3:0.6b` did not suppress the displayed `<think>...</think>` output block.
- **Root Cause Analysis:** In Ollama 0.40.x, prompt suffix directives can be overridden by model template defaults when `thinking.default` is set to `true`. Programmatic API calls using the JSON payload field `"think": false` or stripping thinking blocks at the gateway level provide deterministic control.
- **Resolution / Status:** Verified and enforced programmatically in `labs/chat.py` via `"think": false`.

### ISSUE-003: Windows PATH Reloading in Non-Interactive Shells
- **Observed Behavior:** In freshly spawned sub-processes or certain PowerShell sessions, `ollama` is not discovered on PATH if the user environment variables were updated after the parent process launched.
- **Mitigation:** Use the fully qualified binary path `C:\Users\ASUS\AppData\Local\Programs\Ollama\ollama.exe` or alias in local development scripts.
