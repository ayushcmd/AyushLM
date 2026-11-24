# Changelog

All notable changes to **AyushLM** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Phase 0 repository foundation, planning architecture (`plan-docs/`), and study curriculum (`study-lm/`).
- Ollama runtime verification with base model `qwen3:0.6b` (751.63M parameters, Q4_K_M).
- Custom Modelfile configuration for `ayushlm-v1`.
- Offline keyword retrieval and inference lab (`labs/chat.py`) with unit tests (`tests/test_chat.py`).
- Security architecture with strict public/private knowledge separation and `.gitignore` boundaries.
