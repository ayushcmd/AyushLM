# Changelog

All notable changes to **AyushLM** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Phase 1 Local LLM Foundation & Evaluation Suite:**
  - Custom Ollama model `ayushlm-v1` compiled with anti-hallucination system prompt, $T=0.3$, and 2,048 context.
  - Reproducible 30-case evaluation dataset in `data/evaluation_prompts.json` across 7 testing categories.
  - Test fixtures in `data/knowledge.eval.json` with safe public records and synthetic private test fixtures.
  - Evaluation and benchmarking harness in `labs/evaluation/` (`evaluate.py`, `benchmark.py`, `metrics.py`).
  - Unit test suite expanded with `tests/test_evaluation.py` (15/15 tests passing).
  - Comprehensive empirical evaluation report in `plan-docs/14-phase-1-evaluation-report.md`.
  - In-depth study curriculum chapters in `study-lm/`:
    - `06-model-inference/` (Inference lifecycle, prefill vs decode, KV cache sizing, thinking mode, streaming)
    - `15-authentication-and-security/` (Threat modeling, prompt injection, defense-in-depth)
    - `17-testing-and-evaluation/` (Evaluation metrics, comparative benchmarks, failure analysis)
    - `25-production-engineering/` (Latency vs throughput, TTFT, TPS, percentiles)

### Changed
- Refined evaluation terminology across all documentation to clearly distinguish unit test pass rate, live inference pass rate, factual accuracy, hallucination rate, groundedness, abstention accuracy, authorization correctness, and response latency.
- Mathematically verified and documented the nominal 0.6B tag vs 751.63M parameter count discrepancy using direct GGUF metadata.

### Added (Phase 0)
- Initial repository foundation, planning architecture (`plan-docs/`), and study curriculum (`study-lm/`).
- Verified local environment (Git 2.45, Python 3.14, Node 24, Ollama 0.40).
- Offline keyword retrieval and inference lab (`labs/chat.py`) with initial unit tests (`tests/test_chat.py`).
