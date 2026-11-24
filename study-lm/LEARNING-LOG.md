# Learning Log — Chronological Study Record

> **Log Purpose:** Permanent record of every concept, technology, and experiment mastered during AyushLM development.

---

## Entry 2026-11-24: Phase 0 Bootstrap & Phase 1 Local LLM Initialization

### Concepts Studied & Verified:
1. **Windows Tooling & PowerShell Process Execution:**
   - Evaluated PATH variable resolution in PowerShell 5.1. Resolved non-interactive execution for Ollama installed in `$env:LOCALAPPDATA\Programs\Ollama\ollama.exe`.
   - Verified active Node (`v24.14.0`), npm (`11.20.0`), Python (`3.14.3`), and Git (`2.45.2`).

2. **Ollama Architecture & Model Inspecting:**
   - Inspected `qwen3:0.6b` using `ollama show` and the `/api/tags` and `/api/show` REST APIs.
   - Identified model digest: `7df6b6e09427`, 522 MB download size, format `gguf`, family `qwen3`.
   - **Architectural Analysis of 0.6B vs 751.63M Parameters:**
     Extracted exact GGUF metadata from `model_info`:
     - `general.size_label`: `0.6B`
     - `general.parameter_count`: `751,632,384` (751.63M)
     - `block_count` ($L$): `28` layers
     - `embedding_length` ($d_{model}$): `1024`
     - `feed_forward_length` ($d_{ff}$): `3072` (SwiGLU with 3 projection matrices per layer)
     - `attention.head_count` ($H_q$): `16`, `attention.head_count_kv` ($H_{kv}$): `8` (Grouped Query Attention)
     - Mathematical decomposition: 28 transformer decoder blocks account for $\approx 440.46\text{M}$ parameters. The untied input token embedding table ($V \times d$) and output language model head ($V \times d$) across vocabulary size $V \approx 151,936$ account for $\approx 311.17\text{M}$ parameters. The sum equals exactly the 751.63M parameters allocated in memory. The "0.6B" designation represents the nominal non-embedding transformer backbone size class.

3. **Cloudflare Wrangler CLI & OAuth Mechanics:**
   - Inspected existing Wrangler configuration in `~/.wrangler/config/default.toml`.
   - Verified OAuth token scopes: `workers`, `d1`, `pages`, `ai`, `user`.

4. **GitHub CLI & Multi-Account Switching:**
   - Switched active user from `bat-verse` to `ayushcmd` via `gh auth switch --user ayushcmd`.
   - Verified empty remote repository state via `gh repo view ayushcmd/AyushLM --json isEmpty`.

5. **Baseline LLM Experiments Analysis:**
   - **Experiment 1 (LLM Explanation):** General knowledge coherently generated from pre-training distribution.
   - **Experiment 2 (Ayush Raj Hallucination):** Un-grounded base model fabricated that Ayush Raj was a prominent Google AI researcher who founded Google's AI lab. Identified root cause: ungrounded probabilistic next-token generation matching common biographical patterns.
   - **Experiment 3 (Thinking Controls):** Discovered `/no_think` suffix in CLI does not override default thinking behavior; identified programmatic JSON payload `"think": false` as the robust engineering solution.

6. **Git Repository Initialization & Conventional Commits:**
   - Initialized Git on `main` branch with local identity `ayushcmd` (`ayush_24a12res897@iitp.ac.in`).
   - Created foundation commit `13c5057` (`chore: initialize AyushLM repository`) and pushed to `origin/main`.
   - Created and checked out feature branch `feat/local-inference`.

7. **Custom Ollama Model Compilation & Initial Grounded Inference Observation:**
   - Compiled `models/Modelfile` into `ayushlm-v1` (ID `413cd1407a8d`, 522 MB) with custom anti-hallucination system prompt, $T = 0.3$, and context window $2048$.
   - Tested initial sample inference via `labs/chat.py`:
     - Factual query *"Who is Ayush Raj?"* answered accurately: *"Ayush Raj is the owner of AyushLM."* in an initial single-run latency of **0.77s** (12 tokens, ~15.6 TPS) with verified groundedness against `identity-001`.
     - Missing fact query correctly triggered grounded abstention.
     - *Methodological note:* A single successful response demonstrates functional connectivity and feasibility; formal statistical claims regarding factual accuracy, groundedness, and hallucination rate require the full 30-prompt evaluation benchmark suite.
