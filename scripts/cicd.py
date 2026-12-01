"""Fail-closed GitHub Actions controller for AyushLM's Cloudflare production pair.

Only trusted main SHAs with successful CI reach execute. This script never prints
credential values, changes D1 data, or performs inference calls.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from cicd_policy import EXPECTED_VARS, SECRET_NAMES, deployment_plan, expected_worker_contracts, validate_configuration

ROOT = Path(__file__).resolve().parents[1]
REPOSITORY = "ayushcmd/AyushLM"
WORKER = "ayushlm-api"
PAGES = "ayushlm"
BASE_URL = "https://ayushlm.pages.dev"
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
SHA = re.compile(r"^[0-9a-f]{40}$")


def request(url: str, token: str | None = None, method: str = "GET", body: dict | None = None, timeout: int = 15):
    data = None if body is None else json.dumps(body).encode()
    headers = {"Accept": "application/vnd.github+json" if "api.github.com" in url else "application/json", "User-Agent": "AyushLM-CICD"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if data is not None:
        headers["Content-Type"] = "application/json"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers, method=method), timeout=timeout) as response:
            raw = response.read()
            if not raw:
                return response.status, None
            try:
                return response.status, json.loads(raw)
            except json.JSONDecodeError:
                return response.status, raw.decode("utf-8", errors="replace")
    except urllib.error.HTTPError as error:
        # Never include an upstream response body, which could contain account data.
        return error.code, None


def github(path: str, method: str = "GET", body: dict | None = None):
    token = os.environ.get("GH_TOKEN", "")
    if not token:
        raise RuntimeError("GitHub deployment token unavailable")
    status, data = request(f"https://api.github.com/repos/{REPOSITORY}{path}", token, method, body)
    if status not in (200, 201, 202, 204):
        raise RuntimeError(f"GitHub API {path.split('?')[0]} returned HTTP {status}")
    return data


def cloudflare(path: str, method: str = "GET"):
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    if not token or not account:
        raise RuntimeError("Cloudflare production credentials unavailable")
    status, data = request(f"https://api.cloudflare.com/client/v4/accounts/{account}{path}", token, method)
    if status not in (200, 201, 202) or not isinstance(data, dict) or not data.get("success"):
        raise RuntimeError(f"Cloudflare API {path.split('?')[0]} returned HTTP {status}")
    return data.get("result")


def trusted_candidate() -> str:
    if os.environ.get("GITHUB_REPOSITORY") != REPOSITORY:
        raise RuntimeError("Untrusted repository")
    event = os.environ.get("GITHUB_EVENT_NAME")
    if event == "workflow_run":
        event_path = os.environ.get("GITHUB_EVENT_PATH", "")
        payload = json.loads(Path(event_path).read_text(encoding="utf-8"))
        run = payload.get("workflow_run", {})
        if run.get("name") != "AyushLM CI Pipeline" or run.get("event") != "push" or run.get("head_branch") != "main" or run.get("conclusion") != "success" or run.get("head_repository", {}).get("full_name") != REPOSITORY:
            raise RuntimeError("Deployment requires successful trusted main push CI")
        candidate = run.get("head_sha", "")
        ci_id = run.get("id")
    elif event == "workflow_dispatch" and os.environ.get("GITHUB_REF") == "refs/heads/main":
        candidate = os.environ.get("GITHUB_SHA", "")
        ci_id = None
    else:
        raise RuntimeError("Deployment event is not a trusted main revision")
    if not SHA.fullmatch(candidate):
        raise RuntimeError("Invalid candidate SHA")
    if ci_id:
        run = github(f"/actions/runs/{ci_id}")
        if run.get("head_sha") != candidate or run.get("conclusion") != "success" or run.get("event") != "push":
            raise RuntimeError("CI run does not verify the candidate SHA")
    else:
        runs = github(f"/actions/workflows/ci.yml/runs?head_sha={candidate}&event=push&status=success&per_page=30").get("workflow_runs", [])
        if not any(run.get("head_sha") == candidate and run.get("conclusion") == "success" and run.get("head_branch") == "main" for run in runs):
            raise RuntimeError("No successful main-push CI run found for manual candidate")
    return candidate


def main_head() -> str:
    result = github("/git/ref/heads/main")
    return result["object"]["sha"]


def successful_baselines() -> dict[str, str | None]:
    baselines = {}
    for target in ("worker", "pages"):
        deployments = github(f"/deployments?environment=production-{target}&per_page=100")
        baseline = None
        for deployment in deployments:
            statuses = github(f"/deployments/{deployment['id']}/statuses?per_page=100")
            if statuses and statuses[0].get("state") in ("success", "inactive") and SHA.fullmatch(deployment.get("sha", "")):
                baseline = deployment["sha"]
                break
        baselines[target] = baseline
    return baselines


def write_output(name: str, value: str) -> None:
    path = os.environ.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(f"{name}={value}\n")


def summarize(message: str) -> None:
    print(message, flush=True)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(message + "\n")


def plan() -> None:
    candidate = trusted_candidate()
    if candidate != main_head():
        summarize(f"### Deployment skipped\nCandidate `{candidate}` is no longer the current main revision.")
        write_output("targets", "none")
        return
    validate_configuration(ROOT)
    requested = os.environ.get("DEPLOY_TARGET", "auto")
    baselines = successful_baselines()
    targets = deployment_plan(candidate, baselines, ROOT, requested)
    selected = ",".join(sorted(targets)) or "none"
    write_output("targets", selected)
    write_output("candidate", candidate)
    summarize(f"### Production change plan\nVerified SHA: `{candidate}`. Last successful target SHAs: worker `{baselines['worker'] or 'unknown'}`, pages `{baselines['pages'] or 'unknown'}`. Selected: **{selected}**. Unknown history conservatively selects both targets.")


def run_command(args: list[str], *, cwd: Path = ROOT, show_output: bool = False) -> str:
    result = subprocess.run(args, cwd=cwd, capture_output=True, text=True, check=False)
    if result.returncode:
        raise RuntimeError(f"Command {args[0]} {args[1]} failed (exit {result.returncode})")
    if show_output:
        print(result.stdout)
    return result.stdout


def worker_version() -> str:
    result = cloudflare(f"/workers/scripts/{WORKER}/deployments")
    deployments = result.get("deployments", []) if isinstance(result, dict) else result
    if not deployments or len(deployments[0].get("versions", [])) != 1:
        raise RuntimeError("Worker active deployment is missing or split; cannot safely roll back")
    version = deployments[0]["versions"][0]
    if version.get("percentage") != 100 or not UUID.fullmatch(version.get("version_id", "")):
        raise RuntimeError("Worker active deployment is not a single 100% version")
    return version["version_id"]


def pages_project() -> dict:
    project = cloudflare(f"/pages/projects/{PAGES}")
    if project.get("name") != PAGES or project.get("production_branch") != "main":
        raise RuntimeError("Pages production project drift")
    source = project.get("source") or {}
    if source.get("type") in ("github", "gitlab"):
        raise RuntimeError("Pages has independent Git deployment enabled; disable it before activation")
    if project.get("uses_functions") is False:
        raise RuntimeError("Pages Functions are not active")
    return project


def pages_version() -> str:
    deployment = pages_project().get("canonical_deployment") or {}
    version = deployment.get("id", "")
    if not UUID.fullmatch(version):
        raise RuntimeError("Current Pages production deployment unknown")
    return version


def _has_ai_binding(output: str) -> bool:
    return bool(re.search(r'^\[ai\]\s*\r?\nbinding\s*=\s*"?AI"?\s*$', output, re.MULTILINE))


def verify_worker_bindings(version: str, contracts: list[tuple[dict[str, str], bool]] | None = None) -> None:
    output = run_command(["npx", "wrangler", "versions", "view", version, "--env", "production", "--config", "apps/gateway/wrangler.toml"])
    pairs = dict(re.findall(r'^([A-Z][A-Z0-9_]+) = "([^"]*)"$', output, re.MULTILINE))
    if not re.search(r'^database_id = "a6242e92-afa1-4255-9e71-4b3f56e404c5"$', output, re.MULTILINE):
        raise RuntimeError("Effective D1 database drift")
    candidates = contracts if contracts is not None else [(EXPECTED_VARS, True)]
    mismatch_reasons: list[str] = []
    matched = False
    for expected_vars, require_ai in candidates:
        drifted = [name for name, expected in expected_vars.items() if pairs.get(name) != expected]
        if drifted:
            mismatch_reasons.append(f"Effective Worker variable drift: {drifted[0]}")
            continue
        if require_ai and not _has_ai_binding(output):
            mismatch_reasons.append("Effective Workers AI binding missing")
            continue
        matched = True
        break
    if not matched:
        raise RuntimeError(mismatch_reasons[0] if len(mismatch_reasons) == 1 else f"Effective Worker binding drift ({'; '.join(mismatch_reasons)})")
    listed = json.loads(run_command(["npx", "wrangler", "secret", "list", "--env", "production", "--config", "apps/gateway/wrangler.toml"]))
    names = {item.get("name") for item in listed}
    if not SECRET_NAMES <= names:
        raise RuntimeError("Required Worker secret binding missing")


def smoke(expected_worker: str | None = None, expected_pages: str | None = None, attempts: int = 6) -> None:
    last_error = ""
    for attempt in range(attempts):
        try:
            def get(path: str, method: str = "GET", body: dict | None = None):
                return request(BASE_URL + path, method=method, body=body, timeout=10)
            home_status, _ = request(BASE_URL + "/")
            health_status, health = get("/api/health")
            models_status, models = get("/api/v1/models")
            login_status, _ = get("/api/auth/login", "POST", {"username": "probe", "password": "invalid"})
            admin_status, _ = get("/api/v1/admin/inference")
            voice_status, voice = get("/api/v1/voice/status")
            assert home_status == 200 and health_status == 200 and health.get("status") == "healthy" and health.get("project") == "AyushLM Gateway V2.0.0"
            assert models_status == 200 and any(model.get("id") == "ayushlm-v1" and model.get("routing_mode") in ("auto", "prefer_groq") for model in models.get("data", []))
            assert login_status == 401 and admin_status == 401
            assert voice_status == 200 and voice.get("enabled") is True and voice.get("eligible") is True and voice.get("model") == "gemini-3.8-live" and voice.get("public_knowledge_allowed") is True
            if expected_worker and worker_version() != expected_worker:
                raise RuntimeError("Worker active version drift during smoke")
            if expected_pages and pages_version() != expected_pages:
                raise RuntimeError("Pages active deployment drift during smoke")
            return
        except (AssertionError, AttributeError, RuntimeError, TypeError, urllib.error.URLError) as error:
            last_error = type(error).__name__
            if attempt < attempts - 1:
                time.sleep(3)
    raise RuntimeError(f"Mandatory production smoke failed after {attempts} attempts ({last_error})")


def record_success(target: str, candidate: str, version: str) -> int:
    deployment = github("/deployments", "POST", {"ref": candidate, "environment": f"production-{target}", "auto_merge": False, "required_contexts": [], "description": f"AyushLM {target} {version}"})
    github(f"/deployments/{deployment['id']}/statuses", "POST", {"state": "success", "description": f"Validated production version {version}", "environment_url": BASE_URL})
    return deployment["id"]


def recover(
    previous_worker: str,
    previous_pages: str,
    candidate: str,
    recorded_deployments: list[int],
    previous_contracts: list[tuple[dict[str, str], bool]] | None = None,
) -> list[str]:
    """Restore the Pages/Worker pair without creating an incompatible combination."""
    errors = []
    for deployment_id in recorded_deployments:
        try:
            github(f"/deployments/{deployment_id}/statuses", "POST", {"state": "failure", "description": "Deployment rolled back after later failure"})
        except Exception as error:
            errors.append(f"ledger:{type(error).__name__}")
    try:
        if pages_version() != previous_pages:
            cloudflare(f"/pages/projects/{PAGES}/deployments/{previous_pages}/rollback", "POST")
            if pages_version() != previous_pages:
                raise RuntimeError("Pages rollback did not restore previous deployment")
    except Exception as error:
        errors.append(f"pages:{type(error).__name__}")
    if not any(item.startswith("pages:") for item in errors):
        try:
            if worker_version() != previous_worker:
                run_command(["npx", "wrangler", "rollback", previous_worker, "--env", "production", "--config", "apps/gateway/wrangler.toml", "--message", f"Automated recovery from {candidate[:12]}"])
                if worker_version() != previous_worker:
                    raise RuntimeError("Worker rollback did not restore previous version")
            if previous_contracts is not None:
                verify_worker_bindings(previous_worker, contracts=previous_contracts)
        except Exception as error:
            errors.append(f"worker:{type(error).__name__}")
    try:
        smoke(previous_worker, previous_pages, attempts=3)
    except Exception as error:
        errors.append(f"smoke:{type(error).__name__}")
    return errors


def execute() -> None:
    candidate = trusted_candidate()
    checkout = run_command(["git", "rev-parse", "HEAD"]).strip()
    if checkout != candidate:
        raise RuntimeError("Checkout does not match verified CI SHA")
    # This check runs after the shared deployment concurrency slot is acquired.
    if main_head() != candidate:
        summarize(f"### Deployment superseded\nCandidate `{candidate}` is no longer current main; no production change made.")
        return
    validate_configuration(ROOT)
    baselines = successful_baselines()
    targets = deployment_plan(candidate, baselines, ROOT, os.environ.get("DEPLOY_TARGET", "auto"))
    if not targets:
        summarize(f"### No production changes\nCandidate `{candidate}` changes documentation/tests only since each target's successful deployment.")
        return
    previous_worker = worker_version()
    previous_pages = pages_version()
    previous_contracts = expected_worker_contracts(baselines.get("worker"), ROOT)
    verify_worker_bindings(previous_worker, contracts=previous_contracts)
    smoke(previous_worker, previous_pages, attempts=2)
    current_worker, current_pages = previous_worker, previous_pages
    evidence = {"sha": candidate, "targets": sorted(targets), "timestamp": datetime.now(timezone.utc).isoformat(), "previous_worker": previous_worker, "previous_pages": previous_pages, "status": "started"}
    recorded_deployments: list[int] = []
    try:
        if "worker" in targets:
            run_command(["npx", "wrangler", "deploy", "--env", "production", "--config", "apps/gateway/wrangler.toml"])
            current_worker = worker_version()
            verify_worker_bindings(current_worker)
            smoke(current_worker, previous_pages)
        if "pages" in targets:
            if not (ROOT / "apps/web/dist/index.html").is_file():
                raise RuntimeError("Production Pages build missing")
            run_command(["npm", "run", "deploy:pages", "--workspace=apps/web"])
            current_pages = pages_version()
            smoke(current_worker, current_pages)
        else:
            smoke(current_worker, previous_pages)
        for target in sorted(targets):
            recorded_deployments.append(record_success(target, candidate, current_worker if target == "worker" else current_pages))
        evidence.update({"worker": current_worker, "pages": current_pages, "status": "success"})
        summarize(f"### Cloudflare production deployment succeeded\nSHA `{candidate}`; targets `{','.join(sorted(targets))}`; Worker `{current_worker}` (previous `{previous_worker}`); Pages `{current_pages}` (previous `{previous_pages}`); UTC `{evidence['timestamp']}`. Mandatory smoke passed. No inference request was made.")
    except Exception as error:
        evidence.update({"status": "failed", "error_type": type(error).__name__})
        rollback_errors = recover(previous_worker, previous_pages, candidate, recorded_deployments, previous_contracts=previous_contracts)
        evidence["rollback"] = "verified" if not rollback_errors else ",".join(rollback_errors)
        summarize(f"### Cloudflare deployment failed\nCandidate `{candidate}` failed ({type(error).__name__}). Recovery: `{evidence['rollback']}`. Previous Worker `{previous_worker}`; Pages `{previous_pages}`. Workflow remains failed; inspect the evidence artifact and Cloudflare dashboard before retrying.")
        raise RuntimeError("Production deployment failed; rollback attempted") from None
    finally:
        Path("deployment-evidence.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["plan"]:
            plan()
        elif sys.argv[1:] == ["execute"]:
            execute()
        else:
            raise RuntimeError("Use plan or execute")
    except Exception as error:
        print(f"Deployment controller failed: {type(error).__name__}: {error}", file=sys.stderr)
        raise SystemExit(1)
