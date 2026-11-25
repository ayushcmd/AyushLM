# AyushLM Python Reference Client

> Standard-library reference client for Python applications, background workers, and automation scripts.

---

## 1. Quickstart

```python
import os
from client import AyushLMClient

client = AyushLMClient(api_key=os.environ["AYUSHLM_API_KEY"])

# 1. Non-streaming completion
res = client.create_chat_completion([
    {"role": "user", "content": "What is Ayush Raj's education?"}
])
print(res["choices"][0]["message"]["content"])

# 2. Real-time streaming
for token in client.stream_chat_completion([
    {"role": "user", "content": "List Ayush's main projects."}
]):
    print(token, end="", flush=True)
```

---

## 2. OpenAI SDK Compatibility

Because AyushLM implements OpenAI-compatible schemas, standard OpenAI Python SDKs also work directly:

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://ayushlm-api.ayushcmd08.workers.dev/v1",
    api_key=os.environ["AYUSHLM_API_KEY"],
)

response = client.chat.completions.create(
    model="ayushlm-v1",
    messages=[{"role": "user", "content": "Who is Ayush Raj?"}],
    stream=True,
)

for chunk in response:
    content = chunk.choices[0].delta.content or ""
    print(content, end="", flush=True)
```
