"""Controlled CI/CD policy and recovery-path fixtures; never touches production."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import cicd  # noqa: E402
import cicd_policy  # noqa: E402


class DeploymentPolicyTests(unittest.TestCase):
    def test_approved_production_config_and_pages_proxy(self):
        cicd_policy.validate_configuration(ROOT)

    def test_missing_or_changed_production_config_blocks(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "apps/gateway").mkdir(parents=True)
            (root / "apps/web/functions/api").mkdir(parents=True)
            gateway = (ROOT / "apps/gateway/wrangler.toml").read_text()
            (root / "apps/gateway/wrangler.toml").write_text(gateway.replace('VOICE_ENABLED = "true"', 'VOICE_ENABLED = "false"'))
            (root / "apps/web/wrangler.toml").write_text((ROOT / "apps/web/wrangler.toml").read_text())
            (root / "apps/web/functions/api/[[path]].ts").write_text("")
            with self.assertRaisesRegex(ValueError, "VOICE_ENABLED"):
                cicd_policy.validate_configuration(root)

    def test_runtime_change_matrix(self):
        cases = {
            "apps/gateway/src/index.ts": {"worker"},
            "apps/gateway/wrangler.toml": {"worker"},
            "apps/web/src/App.tsx": {"pages"},
            "apps/web/functions/api/[[path]].ts": {"pages"},
            "apps/web/wrangler.toml": {"pages"},
            "package-lock.json": {"worker", "pages"},
            "package.json": {"worker", "pages"},
            ".github/workflows/deploy.yml": {"worker", "pages"},
            "scripts/cicd.py": {"worker", "pages"},
            "README.md": set(),
            "CHANGELOG.md": set(),
            "plan-docs/screenshots/example.png": set(),
            "apps/gateway/tests/chat.test.ts": set(),
            "apps/web/tests/chat.test.tsx": set(),
            "tests/test_chat.py": set(),
            "shared/runtime.ts": {"worker", "pages"},
        }
        for path, expected in cases.items():
            with self.subTest(path=path):
                self.assertEqual(cicd_policy.classify_paths([path]), expected)

    def test_cumulative_changes_are_per_target(self):
        baseline = {"worker": "old-worker", "pages": "old-pages"}
        def changed(base, candidate, root):
            return ["apps/gateway/src/index.ts"] if base == "old-worker" else ["README.md"]
        with patch.object(cicd_policy, "changed_paths", side_effect=changed):
            self.assertEqual(cicd_policy.deployment_plan("new", baseline, ROOT), {"worker"})

    def test_failed_previous_deployment_preserves_older_baseline(self):
        baseline = {"worker": "last-success", "pages": "last-success"}
        with patch.object(cicd_policy, "changed_paths", return_value=["apps/web/src/App.tsx", "apps/gateway/src/index.ts"]):
            self.assertEqual(cicd_policy.deployment_plan("new-after-failure", baseline, ROOT), {"worker", "pages"})

    def test_unknown_history_conservatively_deploys_both(self):
        with patch.object(cicd_policy, "changed_paths", return_value=None):
            self.assertEqual(cicd_policy.deployment_plan("new", {"worker": None, "pages": None}, ROOT), {"worker", "pages"})

    def test_manual_target_cannot_omit_required_target(self):
        baseline = {"worker": "old", "pages": "old"}
        with patch.object(cicd_policy, "changed_paths", return_value=["apps/web/src/App.tsx"]):
            self.assertEqual(cicd_policy.deployment_plan("new", baseline, ROOT, "worker"), {"worker", "pages"})

    def test_documentation_only_skips_when_history_known(self):
        with patch.object(cicd_policy, "changed_paths", return_value=["README.md", "plan-docs/PROGRESS.md"]):
            self.assertEqual(cicd_policy.deployment_plan("new", {"worker": "old", "pages": "old"}, ROOT), set())

    def test_worker_deployment_requires_single_full_traffic_version(self):
        with patch.object(cicd, "cloudflare", return_value={"deployments": [{"versions": [{"version_id": "a" * 8 + "-aaaa-aaaa-aaaa-" + "a" * 12, "percentage": 50}]}]}):
            with self.assertRaisesRegex(RuntimeError, "single 100%"):
                cicd.worker_version()

    def test_manual_non_main_event_is_rejected(self):
        with patch.dict(os.environ, {"GITHUB_REPOSITORY": cicd.REPOSITORY, "GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_REF": "refs/heads/feature"}):
            with self.assertRaisesRegex(RuntimeError, "not a trusted main"):
                cicd.trusted_candidate()

    def test_failed_ci_is_rejected_even_on_main(self):
        payload = {"workflow_run": {"name": "AyushLM CI Pipeline", "event": "push", "head_branch": "main", "conclusion": "failure", "head_repository": {"full_name": cicd.REPOSITORY}, "head_sha": "a" * 40, "id": 123}}
        with tempfile.TemporaryDirectory() as temp:
            event = Path(temp) / "event.json"
            event.write_text(__import__("json").dumps(payload))
            with patch.dict(os.environ, {"GITHUB_REPOSITORY": cicd.REPOSITORY, "GITHUB_EVENT_NAME": "workflow_run", "GITHUB_EVENT_PATH": str(event)}):
                with self.assertRaisesRegex(RuntimeError, "successful trusted main"):
                    cicd.trusted_candidate()

    def test_missing_cloudflare_secrets_fails_closed(self):
        with patch.dict(os.environ, {"CLOUDFLARE_API_TOKEN": "", "CLOUDFLARE_ACCOUNT_ID": ""}):
            with self.assertRaisesRegex(RuntimeError, "credentials unavailable"):
                cicd.cloudflare("/pages/projects/ayushlm")

    def test_stale_candidate_is_skipped_before_cloudflare_access(self):
        candidate = "a" * 40
        with patch.object(cicd, "trusted_candidate", return_value=candidate), patch.object(cicd, "main_head", return_value="b" * 40), patch.object(cicd, "run_command", return_value=candidate), patch.object(cicd, "cloudflare") as cloudflare:
            cicd.execute()
            cloudflare.assert_not_called()

    def test_smoke_requires_private_admin_gate_and_voice(self):
        responses = {
            "/": (200, "html"),
            "/api/health": (200, {"status": "healthy", "project": "AyushLM Gateway V2.0.0"}),
            "/api/v1/models": (200, {"data": [{"id": "ayushlm-v1", "routing_mode": "prefer_groq"}]}),
            "/api/auth/login": (401, {}),
            "/api/v1/admin/inference": (200, {}),
            "/api/v1/voice/status": (200, {"enabled": True, "eligible": True, "model": "gemini-3.8-live", "public_knowledge_allowed": True}),
        }
        with patch.object(cicd, "request", side_effect=lambda url, **kw: responses[url.removeprefix(cicd.BASE_URL)]):
            with self.assertRaisesRegex(RuntimeError, "Mandatory production smoke failed"):
                cicd.smoke(attempts=1)

    def test_recovery_restores_pages_before_worker(self):
        order = []
        pages = iter(["new-pages", "old-pages"])
        worker = iter(["new-worker", "old-worker"])
        with patch.object(cicd, "pages_version", side_effect=lambda: next(pages)), patch.object(cicd, "worker_version", side_effect=lambda: next(worker)), patch.object(cicd, "cloudflare", side_effect=lambda *args: order.append("pages")), patch.object(cicd, "run_command", side_effect=lambda *args: order.append("worker")), patch.object(cicd, "smoke", side_effect=lambda *args, **kw: order.append("smoke")):
            self.assertEqual(cicd.recover("old-worker", "old-pages", "a" * 40, []), [])
        self.assertEqual(order, ["pages", "worker", "smoke"])

    def test_failed_pages_rollback_keeps_candidate_worker_pair(self):
        with patch.object(cicd, "pages_version", return_value="new-pages"), patch.object(cicd, "cloudflare", side_effect=RuntimeError("simulated rollback failure")), patch.object(cicd, "run_command") as worker_rollback, patch.object(cicd, "smoke", side_effect=RuntimeError("pair not restored")):
            errors = cicd.recover("old-worker", "old-pages", "a" * 40, [])
            worker_rollback.assert_not_called()
        self.assertIn("pages:RuntimeError", errors)
        self.assertIn("smoke:RuntimeError", errors)

    def test_recovery_marks_ledger_failure_after_partial_recording(self):
        with patch.object(cicd, "pages_version", return_value="old-pages"), patch.object(cicd, "worker_version", return_value="old-worker"), patch.object(cicd, "smoke"), patch.object(cicd, "github") as github:
            self.assertEqual(cicd.recover("old-worker", "old-pages", "a" * 40, [42]), [])
            self.assertEqual(github.call_args.args[0], "/deployments/42/statuses")
            self.assertEqual(github.call_args.args[2]["state"], "failure")

    def test_verify_worker_bindings_supports_legacy_transition_and_requires_ai_on_candidate(self):
        legacy_vars_lines = "\n".join(f'{k} = "{v}"' for k, v in cicd_policy.LEGACY_TRANSITION_VARS.items())
        legacy_output = (
            "[vars]\n"
            f"{legacy_vars_lines}\n"
            "[[d1_databases]]\nbinding = \"DB\"\ndatabase_id = \"a6242e92-afa1-4255-9e71-4b3f56e404c5\"\n"
        )
        new_vars_lines = "\n".join(f'{k} = "{v}"' for k, v in cicd_policy.EXPECTED_VARS.items())
        new_without_ai = (
            "[vars]\n"
            f"{new_vars_lines}\n"
            "[[d1_databases]]\nbinding = \"DB\"\ndatabase_id = \"a6242e92-afa1-4255-9e71-4b3f56e404c5\"\n"
        )
        new_with_ai = new_without_ai + "[ai]\nbinding = AI\n"
        secrets_json = '[{"name":"GROQ_API_KEY"},{"name":"GEMINI_API_KEY"},{"name":"OWNER_PASSWORD_HASH"},{"name":"OWNER_PASSWORD_SALT"}]'

        contracts = cicd_policy.expected_worker_contracts(None, ROOT)
        with patch.object(cicd, "run_command", side_effect=[legacy_output, secrets_json]):
            cicd.verify_worker_bindings("old-ver", contracts=contracts)

        with patch.object(cicd, "run_command", side_effect=[new_without_ai, secrets_json]):
            with self.assertRaisesRegex(RuntimeError, "Workers AI binding"):
                cicd.verify_worker_bindings("new-ver")

        with patch.object(cicd, "run_command", side_effect=[new_with_ai, secrets_json]):
            cicd.verify_worker_bindings("new-ver")

    def test_expected_worker_contracts_reads_git_baseline_and_recovery_validates_previous(self):
        legacy_toml = (
            '[env.production]\nname = "ayushlm-api"\n[env.production.vars]\n'
            + "\n".join(f'{k} = "{v}"' for k, v in cicd_policy.LEGACY_TRANSITION_VARS.items())
            + "\n"
        )
        fake_proc = unittest.mock.Mock(returncode=0, stdout=legacy_toml)
        with patch.object(cicd_policy.subprocess, "run", return_value=fake_proc):
            contracts = cicd_policy.expected_worker_contracts("a" * 40, ROOT)
        self.assertEqual(len(contracts), 1)
        baseline_vars, require_ai = contracts[0]
        self.assertFalse(require_ai)
        self.assertEqual(baseline_vars["GROQ_MODEL"], "openai/gpt-oss-20b")
        self.assertEqual(baseline_vars["INFERENCE_ROUTING"], "prefer_groq")
        self.assertEqual(len(cicd_policy.expected_worker_contracts(None, ROOT)), 2)

        legacy_vars_lines = "\n".join(f'{k} = "{v}"' for k, v in cicd_policy.LEGACY_TRANSITION_VARS.items())
        legacy_output = (
            "[vars]\n"
            f"{legacy_vars_lines}\n"
            "[[d1_databases]]\nbinding = \"DB\"\ndatabase_id = \"a6242e92-afa1-4255-9e71-4b3f56e404c5\"\n"
        )
        secrets_json = '[{"name":"GROQ_API_KEY"},{"name":"GEMINI_API_KEY"},{"name":"OWNER_PASSWORD_HASH"},{"name":"OWNER_PASSWORD_SALT"}]'
        worker_seq = iter(["new-worker", "old-worker"])
        with (
            patch.object(cicd, "pages_version", return_value="old-pages"),
            patch.object(cicd, "worker_version", side_effect=lambda: next(worker_seq)),
            patch.object(cicd, "run_command", side_effect=["rollback-ok", legacy_output, secrets_json]),
            patch.object(cicd, "smoke"),
        ):
            self.assertEqual(cicd.recover("old-worker", "old-pages", "a" * 40, [], previous_contracts=contracts), [])


if __name__ == "__main__":
    unittest.main()
