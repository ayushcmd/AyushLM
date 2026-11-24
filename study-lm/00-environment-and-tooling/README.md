# Chapter 00 — Environment, Tooling & Runtime Engineering

## 1. Definition
The development environment is the foundation upon which software is constructed, tested, and maintained. It encompasses the operating system, shell process execution models, environment variable discovery paths, compilers, interpreters, and runtime daemons.

---

## 2. Problem It Solves
Without a standardized, verified runtime environment, applications suffer from the "works on my machine" syndrome, unpredictable dependency incompatibilities, path discovery failures, and runtime execution errors.

---

## 3. Why It Exists
Modern software stacks depend on layered execution environments. Node.js executes JavaScript via V8; Python interprets bytecode via CPython; Ollama hosts GGUF model binaries via native C++ compiled against hardware-specific instruction sets.

---

## 4. Why We Use It in AyushLM
AyushLM bridges native Windows development with Linux serverless cloud deployment. Local verification ensures that:
- Python 3.14 handles offline testing and lab experiments without external package overhead.
- Node.js 24 and npm 11 build the Hono Cloudflare Worker gateway and React frontend.
- Ollama provides a local, low-memory inference server matching production behavior.
- Git maintains atomic, verifiable version history.

---

## 5. How It Works Internally (Windows PowerShell & Process Discovery)
When a command such as `ollama` is executed in PowerShell:
1. PowerShell checks internal cmdlets, aliases, and functions.
2. If not found, it queries `$env:PATH`, traversing directories from left to right.
3. Windows checks executable extensions listed in `$env:PATHEXT` (`.COM`, `.EXE`, `.BAT`, `.CMD`, `.PS1`).
4. If an executable is installed after a shell session starts (e.g. into `$env:LOCALAPPDATA\Programs\Ollama`), the existing process environment table may not reflect the new directory until restarted or reloaded from the Windows Registry (`HKCU\Environment`).

---

## 6. Architecture & Tooling Matrix
```text
Windows 11 Workstation (8 GB RAM)
├── PowerShell 5.1 (CLI Host)
├── Git 2.45.2 (Object Store & Version Control)
├── Python 3.14.3 (Standard Library Lab Engine)
├── Node.js 24.14.0 + npm 11.20.0 (V8 Tooling)
└── Ollama 0.40.17 (Local GGUF Model Server @ 127.0.0.1:11434)
```

---

## 7. Practical Commands & Verification
```powershell
# Verify all installed tool versions
git --version
python --version
node --version
npm --version
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" --version

# Query Ollama REST API directly
Invoke-RestMethod http://127.0.0.1:11434/api/tags
```

---

## 8. Summary & Revision Notes
- Always check PATH resolution when running scripts in automated non-interactive shells.
- Never install redundant third-party tools when built-in runtime capabilities suffice.
