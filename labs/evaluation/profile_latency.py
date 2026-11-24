#!/usr/bin/env python3
"""
AyushLM V1.0 — Latency Breakdown & Profiling Harness
Measures each stage of the request lifecycle:
1. Query Normalization & Tokenization
2. SQL Database Retrieval (Candidate scan)
3. Tag, Alias & Content Scoring
4. Context Construction & Delimiter Budgeting
5. Inference Prompt Evaluation & Generation (TTFT, TPS, Thinking Duration)
"""

import os
import glob
import time
import json
import sqlite3
import urllib.request
import re

OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
MODEL_NAME = "ayushlm-v1"

STOPWORDS = {
    'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'for', 'of', 'at', 'by',
    'to', 'in', 'on', 'with', 'about', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
    'what', 'which', 'who', 'whom', 'where', 'when', 'why', 'how', 'tell', 'my', 'your'
}

def normalize(text):
    norm = text.lower()
    norm = re.sub(r'[?!,.:;()\[\]{}<>/\\|@#$%^&*~`_+=—–-]', ' ', norm)
    return re.sub(r'\s+', ' ', norm).strip()

def tokenize(text):
    norm = normalize(text)
    return [t for t in norm.split() if len(t) >= 2 and t not in STOPWORDS]

def profile_query(query: str, db_path: str):
    print("=" * 65)
    print(f"PROFILING QUERY: \"{query}\"")
    print("=" * 65)

    # 1. Normalization
    t0 = time.perf_counter()
    tokens = tokenize(query)
    norm = normalize(query)
    t_norm = (time.perf_counter() - t0) * 1000

    # 2. SQL Candidate Fetch
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    t0 = time.perf_counter()
    cursor = conn.execute("SELECT id, heading_path, title, content, category FROM knowledge_records WHERE visibility = 'public' AND status = 'active';")
    records = [dict(r) for r in cursor.fetchall()]
    t_sql_fetch = (time.perf_counter() - t0) * 1000

    # 3. Scoring & Ranking
    t0 = time.perf_counter()
    cursor = conn.execute("SELECT record_id, tag FROM knowledge_tags;")
    tags_map = {}
    for r in cursor.fetchall():
        tags_map.setdefault(r['record_id'], set()).add(r['tag'].lower())

    cursor = conn.execute("SELECT record_id, alias, language FROM knowledge_aliases;")
    aliases_map = {}
    for r in cursor.fetchall():
        aliases_map.setdefault(r['record_id'], []).append(dict(r))

    subject_anchors = {'ayush', 'raj', 'ayushcmd', 'you', 'your'}
    topical_tokens = [t for t in tokens if t not in subject_anchors]

    cat_syns = {
        'education': ['study', 'college', 'degree', 'course', 'curriculum', 'semester', 'iit', 'patna'],
        'technical': ['project', 'tech', 'stack', 'coding', 'internship', 'authbridge'],
        'lifestyle': ['music', 'song', 'singer', 'ghazal', 'movie', 'batman', 'spending'],
        'identity': ['name', 'birth', 'philosophy', 'equality', 'personality', 'ambivert'],
    }

    scored = []
    for rec in records:
        score = 0
        rec_tags = tags_map.get(rec['id'], set())
        syns = cat_syns.get(rec['category'].lower(), [])

        has_topical = (len(topical_tokens) == 0) or any(
            t in rec_tags or t in rec['title'].lower() or t in rec['content'].lower() or t in syns
            for t in topical_tokens
        )
        if topical_tokens and not has_topical:
            continue

        for alias_obj in aliases_map.get(rec['id'], []):
            if norm in alias_obj['alias'].lower():
                score += 45
                break

        for tok in tokens:
            if tok in rec_tags:
                score += 15
            if tok in rec['title'].lower():
                score += 20
            if tok in rec['content'].lower():
                score += 10

        if score >= 10:
            scored.append((score, rec))

    scored.sort(key=lambda x: x[0], reverse=True)
    top_records = [item[1] for item in scored[:3]]
    t_scoring = (time.perf_counter() - t0) * 1000

    # 4. Context Construction
    t0 = time.perf_counter()
    ctx_text = "\n".join([f"- [{r['heading_path']}]: {r['content']}" for r in top_records])
    system_prompt = f"You are AyushLM. Answer concisely from verified knowledge:\n{ctx_text}"
    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": query}
    ]
    t_context = (time.perf_counter() - t0) * 1000

    # 5. Ollama Inference
    t0 = time.perf_counter()
    payload = {
        "model": MODEL_NAME,
        "messages": messages,
        "stream": False,
        "options": {
            "temperature": 0.2,
            "top_p": 0.9,
            "num_predict": 512
        }
    }
    req = urllib.request.Request(OLLAMA_URL, data=json.dumps(payload).encode('utf-8'), headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=45) as resp:
        res = json.loads(resp.read().decode('utf-8'))
    t_inference = (time.perf_counter() - t0) * 1000

    # Parse Ollama metadata
    total_dur_ms = res.get('total_duration', 0) / 1e6
    load_dur_ms = res.get('load_duration', 0) / 1e6
    prompt_eval_dur_ms = res.get('prompt_eval_duration', 0) / 1e6
    eval_dur_ms = res.get('eval_duration', 0) / 1e6
    prompt_tokens = res.get('prompt_eval_count', 0)
    eval_tokens = res.get('eval_count', 0)
    thinking_len = len(res.get('message', {}).get('thinking', ''))
    content_len = len(res.get('message', {}).get('content', ''))

    print("\nSTAGE 1-4: GATEWAY & RETRIEVAL DURATION:")
    print(f"  Query Normalization:        {t_norm:.3f} ms")
    print(f"  SQL Candidate Fetch (99):   {t_sql_fetch:.3f} ms")
    print(f"  Scoring & Ranking:          {t_scoring:.3f} ms")
    print(f"  Context Construction:       {t_context:.3f} ms")
    print(f"  Total Retrieval Overhead:   {(t_norm + t_sql_fetch + t_scoring + t_context):.3f} ms")

    print("\nSTAGE 5: OLLAMA MODEL INFERENCE BREAKDOWN:")
    print(f"  Model Load Duration:        {load_dur_ms:.1f} ms")
    print(f"  Prompt Tokens:              {prompt_tokens} tokens")
    print(f"  Prompt Eval Duration:       {prompt_eval_dur_ms:.1f} ms ({(prompt_tokens / (prompt_eval_dur_ms / 1000) if prompt_eval_dur_ms else 0):.1f} prompt tok/s)")
    print(f"  Generation Tokens:          {eval_tokens} tokens")
    print(f"  Generation Duration:        {eval_dur_ms:.1f} ms ({(eval_tokens / (eval_dur_ms / 1000) if eval_dur_ms else 0):.2f} gen tok/s)")
    print(f"  Thinking Characters:        {thinking_len} chars")
    print(f"  Content Characters:         {content_len} chars")
    print(f"  Total Inference Latency:    {t_inference:.1f} ms ({t_inference / 1000:.3f} s)")

    print(f"\nModel Answer: \"{res.get('message', {}).get('content', '').strip()}\"")
    print("=" * 65 + "\n")

    return {
        "query": query,
        "retrieval_overhead_ms": t_norm + t_sql_fetch + t_scoring + t_context,
        "prompt_tokens": prompt_tokens,
        "eval_tokens": eval_tokens,
        "thinking_len": thinking_len,
        "prompt_eval_ms": prompt_eval_dur_ms,
        "eval_dur_ms": eval_dur_ms,
        "total_latency_ms": t_inference
    }

if __name__ == "__main__":
    db_files = glob.glob("apps/gateway/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite")
    if not db_files:
        print("Database not found.")
        exit(1)

    queries = [
        "Which degree and college is Ayush Raj pursuing, and what is his expected graduation year?",
        "Who are Ayush Raj's favourite singers and ghazal artists?",
        "What is Ayush Raj's blood group?" # Unknown fact (abstention test)
    ]

    results = []
    for q in queries:
        res = profile_query(q, db_files[0])
        results.append(res)

    out_file = "plan-docs/evaluation/latency_profile_results.json"
    os.makedirs(os.path.dirname(out_file), exist_ok=True)
    with open(out_file, "w") as f:
        json.dump(results, f, indent=2)
