# 03 — Environment & Tooling Verification

## 1. Verified Development Workstation Specifications

- **Operating System:** Microsoft Windows 11 Home x64
- **Host Architecture:** AMD64 / x86_64
- **Physical Memory (RAM):** 8.0 GB
- **Default Shell:** Windows PowerShell 5.1

---

## 2. Verified Tooling Matrix (Phase 0 Baseline)

| Software / Tool | Installed Version | Verification Status | Command Executed |
| :--- | :--- | :---: | :--- |
| **Git** | `2.45.2.windows.1` | **VERIFIED** | `git --version` |
| **Python** | `3.14.3` | **VERIFIED** | `python --version` |
| **pip** | `26.2.1` | **VERIFIED** | `pip --version` |
| **Node.js** | `v24.14.0` | **VERIFIED** | `node --version` |
| **npm** | `11.20.0` | **VERIFIED** | `npm --version` |
| **Ollama** | `0.40.17` | **VERIFIED** | `& 'C:\Users\ASUS\AppData\Local\Programs\Ollama\ollama.exe' --version` |
| **GitHub CLI (`gh`)** | `2.50+` | **VERIFIED** | `gh auth status` (authenticated as `ayushcmd`) |
| **Cloudflare Wrangler** | `4.118.0` | **VERIFIED** | `npx wrangler whoami` (OAuth authenticated as `ayushcmd08@gmail.com`) |

---

## 3. Verified Base Model Specifications

The base model was downloaded via Ollama and verified using `ollama show qwen3:0.6b` and `http://127.0.0.1:11434/api/tags`:

- **Model Tag:** `qwen3:0.6b`
- **Model Digest / ID:** `7df6b6e09427`
- **Architecture:** `qwen3`
- **Parameter Count:** `751.63M` (Note: While tagged nominally as 0.6B, the reported parameter count is ~751M parameters, which includes embeddings and language modeling head).
- **Quantization:** `Q4_K_M` (4-bit medium k-quantization)
- **Context Window:** `40,960` tokens (Configured in AyushLM to `2,048` tokens for local memory conservation)
- **Embedding Dimension:** `1,024`
- **Format:** `gguf` (ggml runner)
- **Download / Disk Size:** `522 MB`
- **Reported Capabilities:** `completion`, `tools`, `thinking`
- **Thinking Defaults:** `levels: [false, true]`, `default: true`
- **License:** Apache License 2.0

---

## 4. Workstation Operational Commands

### Starting Ollama Service (if not running in system tray)
```powershell
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve
```

### Checking Model Tags via REST API
```powershell
Invoke-RestMethod http://127.0.0.1:11434/api/tags | ConvertTo-Json -Depth 3
```

### Running Offline Unit Tests
```powershell
python -m unittest discover -s tests -v
```

### Testing Cloudflare Authentication Status
```powershell
npx wrangler whoami
```
