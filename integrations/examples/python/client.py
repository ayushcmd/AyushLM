"""
AyushLM V1.0 — Python Reference Client
Standard library implementation (zero third-party dependencies).

Demonstrates:
- Scoped API key authentication
- Non-streaming chat completion
- Server-Sent Events (SSE) streaming
- Error handling and HTTP 429 rate limit inspection

Usage:
    export AYUSHLM_API_KEY="aylm_live_..."
    python integrations/examples/python/client.py
"""

import os
import sys
import json
import urllib.request
import urllib.error
from typing import List, Dict, Generator, Any, Optional

DEFAULT_BASE_URL = "https://ayushlm-api.ayushcmd08.workers.dev"


class AyushLMClient:
    """Python client for AyushLM centralized developer API."""

    def __init__(self, api_key: Optional[str] = None, base_url: Optional[str] = None):
        self.api_key = api_key or os.environ.get("AYUSHLM_API_KEY", "")
        if not self.api_key:
            raise ValueError("AyushLMClient: api_key is required (pass explicitly or set AYUSHLM_API_KEY).")
        self.base_url = (base_url or os.environ.get("AYUSHLM_BASE_URL") or DEFAULT_BASE_URL).rstrip("/")

    def create_chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: str = "ayushlm-v1",
        temperature: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Executes a non-streaming chat completion."""
        url = f"{self.base_url}/v1/chat/completions"
        payload = {
            "model": model,
            "messages": messages,
            "stream": False,
        }
        if temperature is not None:
            payload["temperature"] = temperature

        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=data,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
                "User-Agent": "AyushLM-Python-Client/1.0",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                body = response.read().decode("utf-8")
                return json.loads(body)
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8")
            try:
                parsed = json.loads(err_body)
                msg = parsed.get("error", {}).get("message") or parsed.get("message") or err_body
            except Exception:
                msg = err_body
            raise RuntimeError(f"AyushLM HTTP {e.code} Error: {msg}") from e

    def stream_chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: str = "ayushlm-v1",
    ) -> Generator[str, None, None]:
        """Executes a streaming chat completion, yielding text delta chunks."""
        url = f"{self.base_url}/v1/chat/completions"
        payload = {
            "model": model,
            "messages": messages,
            "stream": True,
        }

        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=data,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
                "User-Agent": "AyushLM-Python-Client/1.0",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=60) as response:
                for line_bytes in response:
                    line = line_bytes.decode("utf-8").strip()
                    if not line:
                        continue
                    if line.startswith("data: "):
                        data_str = line[6:].strip()
                        if data_str == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data_str)
                            delta = chunk.get("choices", [{}])[0].get("delta", {}).get("content", "")
                            if delta:
                                yield delta
                        except json.JSONDecodeError:
                            continue
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8")
            raise RuntimeError(f"AyushLM Streaming HTTP {e.code} Error: {err_body}") from e


if __name__ == "__main__":
    key = os.environ.get("AYUSHLM_API_KEY", "aylm_live_demo_example_key")
    print("=== AyushLM Python Reference Client Demo ===")
    print(f"Connecting to: {DEFAULT_BASE_URL}")
    print(f"API Key prefix: {key[:15]}...")

    client = AyushLMClient(api_key=key)

    print("\n[Stream Test] Asking: 'What college does Ayush Raj attend?'")
    sys.stdout.write("Assistant: ")
    sys.stdout.flush()

    try:
        for token in client.stream_chat_completion(
            [{"role": "user", "content": "What college does Ayush Raj attend?"}]
        ):
            sys.stdout.write(token)
            sys.stdout.flush()
        print("\n\n[OK] Stream finished.")
    except Exception as e:
        print(f"\n[Note] Local demo execution (requires valid live key): {e}")
