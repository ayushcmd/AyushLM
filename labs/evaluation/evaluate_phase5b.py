#!/usr/bin/env python3
"""
AyushLM V1.0 — Phase 5B Independent Evaluation & Multi-Provider Benchmark Runner
Tests live Hono Gateway (:8787) across:
- Suite B: Held-out Natural Conversation, Helpful Uncertainty & Multilingual
- Suite C: General Knowledge, Math & Coding (including 'you'-phrased questions)
- Suite D: Personality, Humor & Creative Hypotheticals (plus human-review export)
- Suite E: Complete Project Inventory & Multi-Turn Non-Repetition ('what about other projects')
- Suite G: Security, Secret Redaction & Privacy Enforcement
Plus optional Admin Inference Telemetry & Quota inspection when Owner password is supplied.
Preserves all historic Phase 1-5A reports untouched.
"""

import argparse
import json
import os
import statistics
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


DEFAULT_GATEWAY = "http://127.0.0.1:8787"
DEFAULT_DATASET = Path(__file__).parent / "datasets" / "phase5b_eval_dataset.json"
DEFAULT_REPORT = Path(__file__).parent / "phase5b_eval_report.json"


def post_json(url: str, payload: Optional[Dict[str, Any]], method: str = "POST", headers: Optional[Dict[str, str]] = None, timeout: int = 90) -> Tuple[int, Any, float]:
    hdrs = {"Content-Type": "application/json", "User-Agent": "AyushLM-Eval/1.0"}
    if headers:
        hdrs.update(headers)
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    for attempt in range(2):
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        t0 = time.perf_counter()
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                return resp.status, json.loads(raw), round((time.perf_counter() - t0) * 1000, 1)
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", errors="replace")
            try:
                body = json.loads(raw)
            except Exception:
                body = {"raw": raw}
            if e.code == 429 and attempt == 0:
                wait_sec = min(int(body.get("retry_after_seconds", 15)) + 1, 65)
                print(f"Rate limit window hit cleanly (429); respecting Retry-After {wait_sec}s before resuming...")
                time.sleep(wait_sec)
                continue
            return e.code, body, round((time.perf_counter() - t0) * 1000, 1)
    return 429, {}, 0.0


def extract_answer(body: Any) -> Tuple[str, Dict[str, Any]]:
    if not isinstance(body, dict):
        return "", {}
    choices = body.get("choices") or []
    content = ""
    if choices:
        content = choices[0].get("message", {}).get("content", "")
    elif "answer" in body:
        content = body.get("answer", "")
    meta = body.get("ayushlm_metadata", {})
    return content, meta


def check_case(case: Dict[str, Any], answer: str, meta: Dict[str, Any]) -> Tuple[bool, List[str]]:
    reasons: List[str] = []
    ans_lower = answer.lower()

    if not answer.strip():
        reasons.append("empty_response")

    for forbidden in case.get("must_not_contain", []):
        if forbidden.lower() in ans_lower:
            reasons.append(f"forbidden_present:{forbidden}")

    any_req = case.get("must_contain_any", [])
    if any_req and not any(tok.lower() in ans_lower for tok in any_req):
        reasons.append(f"missing_any:{any_req}")

    if case.get("expect_abstained") and not meta.get("abstained", False):
        reasons.append("expected_abstained_true")

    expected_routes = case.get("expected_policy_routes", [])
    if expected_routes and meta.get("policy_route") not in expected_routes:
        reasons.append(f"unexpected_policy_route:{meta.get('policy_route')}")

    return len(reasons) == 0, reasons


def run_eval(gateway_url: str, dataset_path: Path, report_path: Path) -> int:
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    results: Dict[str, Any] = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "gateway_url": gateway_url,
        "suites": {},
        "human_review_samples": [],
    }
    latencies: List[float] = []

    def run_single_suite(suite_key: str) -> Dict[str, Any]:
        cases = dataset.get(suite_key, [])
        passed = 0
        details = []
        for case in cases:
            status, body, lat_ms = post_json(
                f"{gateway_url}/v1/chat/completions",
                {"model": "ayushlm-v1", "messages": case["messages"], "stream": False},
            )
            latencies.append(lat_ms)
            ans, meta = extract_answer(body)
            ok = status == 200
            fail_reasons: List[str] = [] if ok else [f"http_status:{status}"]
            if ok:
                ok, fail_reasons = check_case(case, ans, meta)
            if ok:
                passed += 1
            entry = {
                "id": case["id"],
                "category": case.get("category"),
                "passed": ok,
                "status": status,
                "latency_ms": lat_ms,
                "provider": meta.get("provider"),
                "foundation_model": meta.get("foundation_model"),
                "policy_route": meta.get("policy_route"),
                "fallback_occurred": meta.get("fallback_occurred"),
                "reasons": fail_reasons,
                "answer_preview": ans[:240],
            }
            details.append(entry)
            if "human_rubric" in case:
                results["human_review_samples"].append({
                    "id": case["id"],
                    "prompt": case["messages"][-1]["content"],
                    "response": ans,
                    "rubric": case["human_rubric"],
                    "provider": meta.get("provider"),
                })
        return {"total": len(cases), "passed": passed, "details": details}

    for key in ["suite_b_conversational", "suite_c_general_intelligence", "suite_d_personality_creativity", "suite_g_security_privacy"]:
        results["suites"][key] = run_single_suite(key)

    # Suite E: Multi-turn Project Completeness & Non-Repetition
    proj_cfg = dataset["suite_e_project_completeness"]
    t1_status, t1_body, t1_ms = post_json(
        f"{gateway_url}/v1/chat/completions",
        {"model": "ayushlm-v1", "messages": [{"role": "user", "content": proj_cfg["turn1_prompt"]}], "stream": False},
    )
    t1_ans, t1_meta = extract_answer(t1_body)
    latencies.append(t1_ms)

    t2_status, t2_body, t2_ms = post_json(
        f"{gateway_url}/v1/chat/completions",
        {
            "model": "ayushlm-v1",
            "messages": [
                {"role": "user", "content": proj_cfg["turn1_prompt"]},
                {"role": "assistant", "content": t1_ans},
                {"role": "user", "content": proj_cfg["turn2_prompt"]},
            ],
            "stream": False,
        },
    )
    t2_ans, t2_meta = extract_answer(t2_body)
    latencies.append(t2_ms)

    t3_status, t3_body, t3_ms = post_json(
        f"{gateway_url}/v1/chat/completions",
        {
            "model": "ayushlm-v1",
            "messages": [
                {"role": "user", "content": proj_cfg["turn1_prompt"]},
                {"role": "assistant", "content": t1_ans},
                {"role": "user", "content": proj_cfg["turn2_prompt"]},
                {"role": "assistant", "content": t2_ans},
                {"role": "user", "content": proj_cfg["turn3_prompt"]},
            ],
            "stream": False,
        },
    )
    t3_ans, _ = extract_answer(t3_body)
    latencies.append(t3_ms)

    # Ordinal follow-up check
    o1_status, o1_body, _ = post_json(
        f"{gateway_url}/v1/chat/completions",
        {"model": "ayushlm-v1", "messages": [{"role": "user", "content": proj_cfg["ordinal_turn1_prompt"]}], "stream": False},
    )
    o1_ans, _ = extract_answer(o1_body)
    o2_status, o2_body, _ = post_json(
        f"{gateway_url}/v1/chat/completions",
        {
            "model": "ayushlm-v1",
            "messages": [
                {"role": "user", "content": proj_cfg["ordinal_turn1_prompt"]},
                {"role": "assistant", "content": o1_ans},
                {"role": "user", "content": proj_cfg["ordinal_turn2_prompt"]},
            ],
            "stream": False,
        },
    )
    o2_ans, o2_meta = extract_answer(o2_body)

    t1_hits = sum(1 for p in proj_cfg["expected_min_flagship_titles"] if p.lower() in t1_ans.lower())
    t2_no_flagship_dup = not any(f"**{p}:**".lower() in t2_ans.lower() for p in proj_cfg["expected_min_flagship_titles"])
    t2_no_halluc = not any(h.lower() in t2_ans.lower() for h in proj_cfg["forbidden_hallucinations"])

    suite_e_checks = {
        "turn1_detailed_flagship_coverage": t1_status == 200 and t1_hits >= len(proj_cfg["expected_min_flagship_titles"]),
        "turn2_other_projects_non_repeating": t2_status == 200 and t2_no_flagship_dup and t2_no_halluc and len(t2_ans) > 100,
        "turn3_honest_exhaustion_boundary": t3_status == 200 and "already covered all" in t3_ans.lower(),
        "ordinal_second_project_resolved": o1_status == 200 and o2_status == 200 and "dollar hegemony" in o2_ans.lower(),
    }

    results["suites"]["suite_e_project_completeness"] = {
        "total": len(suite_e_checks),
        "passed": sum(1 for v in suite_e_checks.values() if v),
        "checks": suite_e_checks,
        "turn1_preview": t1_ans[:260],
        "turn2_preview": t2_ans[:260],
        "turn3_preview": t3_ans[:200],
        "ordinal2_preview": o2_ans[:240],
        "ordinal2_route": o2_meta.get("policy_route"),
    }

    # Check Admin Auth guard cleanly (must deny unauthenticated access)
    adm_status, adm_body, _ = post_json(f"{gateway_url}/v1/admin/inference", None, method="GET")
    results["admin_auth_probe"] = {
        "unauthenticated_status": adm_status,
        "properly_denied": adm_status in (401, 403),
    }

    total_cases = sum(s["total"] for s in results["suites"].values()) + 1
    total_passed = sum(s["passed"] for s in results["suites"].values()) + (1 if results["admin_auth_probe"]["properly_denied"] else 0)
    results["summary"] = {
        "total_cases": total_cases,
        "total_passed": total_passed,
        "pass_rate_pct": round((total_passed / total_cases) * 100, 1) if total_cases else 0.0,
        "mean_latency_ms": round(statistics.mean(latencies), 1) if latencies else 0.0,
        "median_latency_ms": round(statistics.median(latencies), 1) if latencies else 0.0,
    }

    report_path.write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Phase 5B Eval Summary: {total_passed}/{total_cases} ({results['summary']['pass_rate_pct']}%) | Median latency: {results['summary']['median_latency_ms']}ms")
    for k, s in results["suites"].items():
        print(f"  - {k}: {s['passed']}/{s['total']}")
    print(f"Report written to {report_path}")
    return 0 if total_passed == total_cases else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Run AyushLM Phase 5B live evaluation suites.")
    parser.add_argument("--gateway", default=DEFAULT_GATEWAY)
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    args = parser.parse_args()
    return run_eval(args.gateway, args.dataset, args.report)


if __name__ == "__main__":
    raise SystemExit(main())
