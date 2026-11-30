# Contributing to AyushLM

Thank you for your interest in contributing to **AyushLM**! This project is engineered with a strict focus on privacy boundaries, architectural clarity, and verifiable testing.

## 1. Prerequisites

- **Node.js:** 22+ (verified on Node 24) and **npm** 11+
- **Python:** 3.11+ (verified on Python 3.14)
- **Git:** 2.45+

## 2. Local Setup

```powershell
git clone https://github.com/ayushcmd/AyushLM.git
cd AyushLM
npm install
cp .env.example apps/gateway/.dev.vars
npm run d1:migrate:local
```

Start the local servers:
```powershell
# Terminal 1: API Gateway (http://127.0.0.1:8787)
npm run gateway:dev

# Terminal 2: Web Frontend (http://localhost:5173)
npm run dev --workspace=apps/web
```

## 3. Branching & Conventional Commits

- Never commit directly to `main`.
- Use focused branches: `feat/<name>`, `fix/<name>`, `docs/<name>`, `refactor/<name>`, `test/<name>`, `chore/<name>`.
- Follow **Conventional Commits**: `type(scope): imperative description` (e.g., `fix(voice): enforce lease renewal`).

## 4. Code Style & Testing

- **TypeScript (`apps/gateway`, `apps/web`):** Strict mode (`tsc --noEmit` must pass with zero errors). Keep functions modular and avoid duplicating logic.
- **Python (`labs/`, `tests/`):** Standard-library compatible where possible; `unittest` suite must pass.
- **Required Checks Before Opening a PR:**
  ```powershell
  npm test --workspace=apps/gateway
  npm test --workspace=apps/web
  python -m unittest discover -s tests -v
  npm run typecheck --workspace=apps/gateway
  npm run typecheck --workspace=apps/web
  npm run build --workspace=apps/web
  ```
- **Documentation:** Update relevant `plan-docs/` or `docs/` entries when changing behavior or APIs.

## 5. Security & Privacy Rules

- **Never** commit `.env`, `.dev.vars`, API keys, tokens, passwords, or `ayush_datasets/` personal files.
- **Never** weaken `visibility = 'public'` SQL isolation or external provider privacy gates.
- All automated tests must pass using mocked or isolated fixtures without requiring live provider credentials.

## 6. Licensing

By submitting a contribution, you agree that your original contributions are licensed under the **Apache License, Version 2.0** ([LICENSE](LICENSE)). See [BRANDING.md](BRANDING.md) for excluded branding and personal assets.
