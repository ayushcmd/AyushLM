"""Pure policy checks for the production deployment workflow."""

from __future__ import annotations

import subprocess
import tomllib
from pathlib import Path


LEGACY_TRANSITION_VARS = {
    "ENVIRONMENT": "production",
    "DEFAULT_VISIBILITY": "private",
    "OLLAMA_ENABLED": "false",
    "GROQ_ENABLED": "true",
    "GROQ_MODEL": "openai/gpt-oss-20b",
    "GROQ_ADVANCED_MODEL": "openai/gpt-oss-120b",
    "GROQ_ALLOW_PRIVATE_DATA": "false",
    "GEMINI_ENABLED": "true",
    "GEMINI_MODEL": "gemini-3.1-flash-lite",
    "GEMINI_FREE_TIER_VERIFIED": "true",
    "GEMINI_ALLOW_PUBLIC_KNOWLEDGE": "false",
    "GEMINI_ALLOW_PRIVATE_DATA": "false",
    "INFERENCE_ROUTING": "prefer_groq",
    "INFERENCE_FALLBACK": "true",
    "INFERENCE_COLLABORATION": "false",
    "OPENROUTER_ENABLED": "false",
    "VOICE_ENABLED": "true",
    "VOICE_PROVIDER": "gemini",
    "GEMINI_LIVE_MODEL": "gemini-3.8-live",
    "GEMINI_LIVE_FREE_TIER_VERIFIED": "true",
    "VOICE_KNOWLEDGE_ONLY": "true",
    "VOICE_ALLOW_PUBLIC_KNOWLEDGE": "true",
    "VOICE_ALLOW_PRIVATE_DATA": "false",
    "GEMINI_LIVE_MAX_RPM": "6",
    "GEMINI_LIVE_MAX_RPD": "100",
    "GEMINI_LIVE_MAX_TPM": "50000",
    "GEMINI_LIVE_MAX_TPD": "100000",
    "VOICE_MAX_SESSION_SECONDS": "300",
    "VOICE_IDLE_TIMEOUT_SECONDS": "30",
    "VOICE_MAX_CONCURRENT_SESSIONS_PER_VISITOR": "1",
    "VOICE_MAX_CONCURRENT_SESSIONS_GLOBAL": "1",
}

EXPECTED_VARS = {
    "ENVIRONMENT": "production",
    "DEFAULT_VISIBILITY": "private",
    "OLLAMA_ENABLED": "false",
    "GROQ_ENABLED": "true",
    "GROQ_MODEL": "openai/gpt-oss-120b",
    "GROQ_ADVANCED_MODEL": "openai/gpt-oss-120b",
    "GROQ_ALLOW_PRIVATE_DATA": "false",
    "GEMINI_ENABLED": "true",
    "GEMINI_MODEL": "gemini-3.8-flash",
    "GEMINI_FREE_TIER_VERIFIED": "false",
    "GEMINI_ALLOW_PUBLIC_KNOWLEDGE": "false",
    "GEMINI_ALLOW_PRIVATE_DATA": "false",
    "WORKERS_AI_ENABLED": "true",
    "WORKERS_AI_MODEL": "@cf/zai-org/glm-4.7-flash",
    "WORKERS_AI_ALLOW_PUBLIC_KNOWLEDGE": "false",
    "WORKERS_AI_ALLOW_PRIVATE_DATA": "false",
    "WORKERS_AI_DAILY_NEURON_LIMIT": "10000",
    "INFERENCE_ROUTING": "auto",
    "INFERENCE_FALLBACK": "true",
    "INFERENCE_COLLABORATION": "false",
    "OPENROUTER_ENABLED": "false",
    "VOICE_ENABLED": "true",
    "VOICE_PROVIDER": "gemini",
    "GEMINI_LIVE_MODEL": "gemini-3.8-live",
    "GEMINI_LIVE_FREE_TIER_VERIFIED": "true",
    "VOICE_KNOWLEDGE_ONLY": "true",
    "VOICE_ALLOW_PUBLIC_KNOWLEDGE": "true",
    "VOICE_ALLOW_PRIVATE_DATA": "false",
    "GEMINI_LIVE_MAX_RPM": "6",
    "GEMINI_LIVE_MAX_RPD": "100",
    "GEMINI_LIVE_MAX_TPM": "50000",
    "GEMINI_LIVE_MAX_TPD": "100000",
    "VOICE_MAX_SESSION_SECONDS": "300",
    "VOICE_IDLE_TIMEOUT_SECONDS": "30",
    "VOICE_MAX_CONCURRENT_SESSIONS_PER_VISITOR": "1",
    "VOICE_MAX_CONCURRENT_SESSIONS_GLOBAL": "1",
}

SECRET_NAMES = {"GROQ_API_KEY", "GEMINI_API_KEY", "OWNER_PASSWORD_HASH", "OWNER_PASSWORD_SALT"}


def expected_worker_contracts(baseline_sha: str | None, root: Path) -> list[tuple[dict[str, str], bool]]:
    """Returns acceptable (expected_vars, require_ai_binding) pairs for the active pre-deploy Worker."""
    if baseline_sha:
        show = subprocess.run(
            ["git", "show", f"{baseline_sha}:apps/gateway/wrangler.toml"],
            cwd=root,
            check=False,
            capture_output=True,
            text=True,
        )
        if show.returncode == 0:
            gateway = tomllib.loads(show.stdout)
            production = gateway.get("env", {}).get("production", {})
            raw_vars = production.get("vars", {})
            vars_contract = {
                str(k): str(v)
                for k, v in raw_vars.items()
                if str(k) in (EXPECTED_VARS.keys() | LEGACY_TRANSITION_VARS.keys()) and str(k) not in SECRET_NAMES
            }
            if vars_contract:
                return [(vars_contract, production.get("ai") == {"binding": "AI"})]
    return [(EXPECTED_VARS, True), (LEGACY_TRANSITION_VARS, False)]


def validate_configuration(root: Path) -> None:
    with (root / "apps/gateway/wrangler.toml").open("rb") as handle:
        gateway = tomllib.load(handle)
    with (root / "apps/web/wrangler.toml").open("rb") as handle:
        pages = tomllib.load(handle)
    production = gateway["env"]["production"]
    if production.get("name") != "ayushlm-api":
        raise ValueError("Production Worker name drift")
    databases = production.get("d1_databases", [])
    if len(databases) != 1 or databases[0].get("binding") != "DB" or databases[0].get("database_name") != "ayushlm-production" or databases[0].get("database_id") != "a6242e92-afa1-4255-9e71-4b3f56e404c5":
        raise ValueError("Production D1 identity drift")
    if production.get("ai") != {"binding": "AI"}:
        raise ValueError("Production Workers AI binding drift")
    if pages.get("name") != "ayushlm" or pages.get("pages_build_output_dir") != "dist":
        raise ValueError("Pages project or output directory drift")
    if pages.get("services") != [{"binding": "AYUSHLM_API", "service": "ayushlm-api"}]:
        raise ValueError("Pages service binding drift")
    variables = production.get("vars", {})
    for name, expected in EXPECTED_VARS.items():
        if variables.get(name) != expected:
            raise ValueError(f"Production variable {name} does not match approved value")
    if SECRET_NAMES & variables.keys():
        raise ValueError("Secret value was placed in committed production variables")
    if not (root / "apps/web/functions/api/[[path]].ts").is_file():
        raise ValueError("Pages API proxy Function missing")


def classify_paths(paths: list[str]) -> set[str]:
    targets: set[str] = set()
    for path in paths:
        path = path.replace("\\", "/")
        if path.startswith(("apps/gateway/tests/", "apps/web/tests/", "tests/")):
            continue
        if path.startswith(("plan-docs/", "study-lm/", "docs/", "asset/public/previews/", ".github/ISSUE_TEMPLATE/")) or path in {
            "README.md", "CHANGELOG.md", "RELEASE_NOTES_v2.0.0.md", "ROADMAP.md", "AGENTS.md"
        }:
            continue
        if path.startswith("scripts/verify_") or path.startswith("scripts/verify-v"):
            continue
        if path.startswith("apps/gateway/"):
            targets.add("worker")
        elif path.startswith("apps/web/"):
            targets.add("pages")
        elif path.startswith(".github/workflows/") or path.startswith("scripts/cicd") or path in {"package.json", "package-lock.json"}:
            targets.update(("worker", "pages"))
        else:
            # Unknown shared/build inputs must be deployed conservatively.
            targets.update(("worker", "pages"))
    return targets


def changed_paths(base: str | None, candidate: str, root: Path) -> list[str] | None:
    if not base:
        return None
    ancestor = subprocess.run(["git", "merge-base", "--is-ancestor", base, candidate], cwd=root, check=False)
    if ancestor.returncode != 0:
        return None
    diff = subprocess.run(["git", "diff", "--name-only", "--no-renames", f"{base}..{candidate}"], cwd=root, check=True, capture_output=True, text=True)
    return [line for line in diff.stdout.splitlines() if line]


def deployment_plan(candidate: str, baselines: dict[str, str | None], root: Path, requested: str = "auto") -> set[str]:
    if requested not in {"auto", "all", "worker", "pages"}:
        raise ValueError("Invalid deployment target")
    required: set[str] = set()
    for target in ("worker", "pages"):
        paths = changed_paths(baselines.get(target), candidate, root)
        if paths is None or target in classify_paths(paths):
            required.add(target)
    if requested == "all":
        required.update(("worker", "pages"))
    elif requested in {"worker", "pages"}:
        required.add(requested)
    return required
