# Learning Log — Chronological Study Record

> **Log Purpose:** Permanent record of every concept, technology, and experiment mastered during AyushLM development.

---

## Entry 2026-11-24: Phase 0 Bootstrap & Baseline Experiments

### Concepts Studied & Verified:
1. **Windows Tooling & PowerShell Process Execution:**
   - Evaluated PATH variable resolution in PowerShell 5.1. Resolved non-interactive execution for Ollama installed in `$env:LOCALAPPDATA\Programs\Ollama\ollama.exe`.
   - Verified active Node (`v24.14.0`), npm (`11.20.0`), Python (`3.14.3`), and Git (`2.45.2`).

2. **Ollama Architecture & Model Inspecting:**
   - Inspected `qwen3:0.6b` using `ollama show` and the `/api/tags` REST API.
   - Identified model digest: `7df6b6e09427`, 522 MB download size, format `gguf`, family `qwen3`.
   - Investigated nominal 0.6B tag vs 751.63M reported parameters: mathematically resolved as the sum of ~596M transformer backbone parameters plus ~155M token embedding matrix parameters.

3. **Cloudflare Wrangler CLI & OAuth Mechanics:**
   - Inspected existing Wrangler configuration in `~/.wrangler/config/default.toml`.
   - Verified OAuth token scopes: `workers`, `d1`, `pages`, `ai`, `user`.

4. **GitHub CLI & Multi-Account Switching:**
   - Switched active user from `bat-verse` to `ayushcmd` via `gh auth switch --user ayushcmd`.
   - Verified empty remote repository state via `gh repo view ayushcmd/AyushLM --json isEmpty`.

5. **Baseline LLM Experiments Analysis:**
   - **Experiment 1 (LLM Explanation):** General knowledge coherently generated from pre-training distribution.
   - **Experiment 2 (Ayush Raj Hallucination):** Model fabricated that Ayush Raj was a prominent Google AI researcher who founded Google's AI lab. Identified root cause: ungrounded probabilistic next-token generation matching common internet biography structures.
   - **Experiment 3 (Thinking Controls):** Discovered `/no_think` suffix in CLI does not override default thinking behavior; identified programmatic JSON payload `"think": false` as the robust engineering solution.

6. **Git Repository Initialization & Conventional Commits:**
   - Initialized Git on `main` branch with local identity `ayushcmd` (`ayush_24a12res897@iitp.ac.in`).
   - Established strict Conventional Commits standard and branch governance.
