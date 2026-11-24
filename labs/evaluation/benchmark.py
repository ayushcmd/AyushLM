"""Runtime benchmarking harness for AyushLM V1.0.
Measures cold/warm latency, streaming Time-To-First-Token (TTFT), tokens-per-second throughput,
and server-reported profiling metrics.
"""
import argparse
import datetime
import json
import math
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from labs.evaluation.metrics import summarize_numeric_series

BENCHMARK_PROMPTS = [
    "Who is Ayush Raj?",
    "What is AyushLM V1.0?",
    "What base model does AyushLM use?",
    "Explain what a large language model is in three concise sentences.",
    "What is the capital of France?"
]

def measure_streaming_ttft(model: str, prompt: str, temperature: float = 0.3, base_url: str = 'http://127.0.0.1:11434'):
    """Measures Time-To-First-Token (TTFT) and full streaming duration using SSE / NDJSON stream."""
    payload = {
        'model': model,
        'stream': True,
        'think': False,
        'options': {'temperature': temperature, 'num_predict': 128},
        'messages': [{'role': 'user', 'content': prompt}]
    }
    req = Request(
        f"{base_url.rstrip('/')}/api/chat",
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST'
    )
    
    start_time = time.perf_counter()
    first_token_time = None
    token_count = 0
    full_text = []
    
    with urlopen(req, timeout=60) as resp:
        for line in resp:
            if not line:
                continue
            chunk = json.loads(line.decode('utf-8'))
            chunk_content = chunk.get('message', {}).get('content', '')
            if chunk_content and first_token_time is None:
                first_token_time = time.perf_counter()
            if chunk_content:
                token_count += 1
                full_text.append(chunk_content)
            if chunk.get('done', False):
                break
                
    end_time = time.perf_counter()
    ttft = (first_token_time - start_time) if first_token_time else (end_time - start_time)
    total_time = end_time - start_time
    streaming_tps = (token_count / (end_time - first_token_time)) if (first_token_time and end_time > first_token_time) else 0.0
    
    return {
        'ttft_sec': round(ttft, 4),
        'total_stream_sec': round(total_time, 4),
        'token_count': token_count,
        'streaming_tps': round(streaming_tps, 2),
        'text': ''.join(full_text).strip()
    }

def measure_unary_inference(model: str, prompt: str, temperature: float = 0.3, max_tokens: int = 192, base_url: str = 'http://127.0.0.1:11434'):
    """Measures unary non-streaming request collecting exact server metrics."""
    payload = {
        'model': model,
        'stream': False,
        'think': False,
        'options': {'temperature': temperature, 'num_predict': max_tokens, 'num_ctx': 2048},
        'messages': [{'role': 'user', 'content': prompt}]
    }
    req = Request(
        f"{base_url.rstrip('/')}/api/chat",
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST'
    )
    
    client_start = time.perf_counter()
    with urlopen(req, timeout=60) as resp:
        res = json.load(resp)
    client_latency = time.perf_counter() - client_start
    
    total_dur_ns = res.get('total_duration', 0)
    load_dur_ns = res.get('load_duration', 0)
    prompt_eval_dur_ns = res.get('prompt_eval_duration', 0)
    eval_dur_ns = res.get('eval_duration', 0)
    prompt_eval_count = res.get('prompt_eval_count', 0)
    eval_count = res.get('eval_count', 0)
    
    prompt_tps = (prompt_eval_count / (prompt_eval_dur_ns / 1e9)) if prompt_eval_dur_ns > 0 else 0.0
    eval_tps = (eval_count / (eval_dur_ns / 1e9)) if eval_dur_ns > 0 else 0.0
    
    return {
        'client_latency_sec': round(client_latency, 4),
        'server_total_sec': round(total_dur_ns / 1e9, 4),
        'server_load_sec': round(load_dur_ns / 1e9, 4),
        'server_prompt_eval_sec': round(prompt_eval_dur_ns / 1e9, 4),
        'server_eval_sec': round(eval_dur_ns / 1e9, 4),
        'prompt_tokens': prompt_eval_count,
        'output_tokens': eval_count,
        'prompt_tps': round(prompt_tps, 2),
        'generation_tps': round(eval_tps, 2),
        'response_text': res.get('message', {}).get('content', '').strip()
    }

def run_benchmarks(model: str = 'ayushlm-v1', iterations: int = 5, temperature: float = 0.3):
    print(f"\n=======================================================")
    print(f"AYUSHLM RUNTIME BENCHMARK SUITE")
    print(f"Target Model: {model} | Iterations: {iterations} | Temp: {temperature}")
    print(f"Hardware: Windows 11 x64, 8.0 GB RAM (Sequential Execution)")
    print(f"=======================================================\n")
    
    # 1. First request characterization (Cold / Initial Model State)
    print("1. Profiling initial request...")
    initial_res = measure_unary_inference(model, BENCHMARK_PROMPTS[0], temperature=temperature)
    print(f"   Initial Client Latency: {initial_res['client_latency_sec']}s (Server Total: {initial_res['server_total_sec']}s)")
    print(f"   Model Load Time:       {initial_res['server_load_sec']}s")
    print(f"   Generation Throughput: {initial_res['generation_tps']} TPS ({initial_res['output_tokens']} tokens)")
    
    # 2. Repeated Warm Inference Runs
    print(f"\n2. Executing {iterations} repeated warm runs...")
    client_latencies = []
    server_totals = []
    generation_speeds = []
    prompt_speeds = []
    
    for i in range(1, iterations + 1):
        prompt = BENCHMARK_PROMPTS[i % len(BENCHMARK_PROMPTS)]
        run = measure_unary_inference(model, prompt, temperature=temperature)
        client_latencies.append(run['client_latency_sec'])
        server_totals.append(run['server_total_sec'])
        generation_speeds.append(run['generation_tps'])
        prompt_speeds.append(run['prompt_tps'])
        print(f"   Run #{i:02d}: Client={run['client_latency_sec']}s | Server={run['server_total_sec']}s | TPS={run['generation_tps']}")
        time.sleep(0.5) # Brief cooldown between sequential runs
        
    # 3. Streaming TTFT Benchmarking
    print("\n3. Measuring Streaming Time-To-First-Token (TTFT)...")
    ttft_results = []
    for i in range(3):
        stream_res = measure_streaming_ttft(model, BENCHMARK_PROMPTS[i % len(BENCHMARK_PROMPTS)], temperature=temperature)
        ttft_results.append(stream_res['ttft_sec'])
        print(f"   Stream #{i+1}: TTFT = {stream_res['ttft_sec']}s | Total Stream = {stream_res['total_stream_sec']}s | TPS = {stream_res['streaming_tps']}")
        time.sleep(0.5)
        
    # 4. Temperature Sweep (0.0 vs 0.3 vs 0.7)
    print("\n4. Running Temperature Configuration Sweep (T=0.0 vs 0.3 vs 0.7)...")
    temp_sweep = {}
    sweep_prompt = "Who is Ayush Raj?"
    for temp in [0.0, 0.3, 0.7]:
        t_res = measure_unary_inference(model, sweep_prompt, temperature=temp)
        temp_sweep[f"T={temp}"] = {
            'temperature': temp,
            'client_latency_sec': t_res['client_latency_sec'],
            'generation_tps': t_res['generation_tps'],
            'output_tokens': t_res['output_tokens'],
            'response_snippet': t_res['response_text'][:80]
        }
        print(f"   [Temp={temp}] Latency: {t_res['client_latency_sec']}s | TPS: {t_res['generation_tps']} | Output: \"{t_res['response_text'][:50]}...\"")
        time.sleep(0.5)
        
    summary = {
        'timestamp': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'model': model,
        'iterations': iterations,
        'temperature': temperature,
        'initial_request': initial_res,
        'warm_client_latency': summarize_numeric_series(client_latencies),
        'warm_server_total': summarize_numeric_series(server_totals),
        'generation_tps': summarize_numeric_series(generation_speeds),
        'prompt_eval_tps': summarize_numeric_series(prompt_speeds),
        'streaming_ttft': summarize_numeric_series(ttft_results),
        'temperature_sweep': temp_sweep,
        'methodological_notes': {
            'percentile_method': 'Linear interpolation of nearest ranks',
            'sample_size_caveat': 'Small sample sizes (N=5) reflect local baseline benchmarking and have expected statistical variance.',
            'server_vs_client_latency': 'Client latency includes OS socket establishment, HTTP framing, serialization and deserialization overhead; server duration measures internal ggml compute time.'
        }
    }
    
    print("\n=======================================================")
    print("BENCHMARK EXECUTIVE SUMMARY")
    print(f"Client Latency (Mean):        {summary['warm_client_latency']['mean']}s (Median: {summary['warm_client_latency']['median']}s, P95: {summary['warm_client_latency']['p95']}s)")
    print(f"Server Compute Duration:      {summary['warm_server_total']['mean']}s")
    print(f"Streaming TTFT (Mean):        {summary['streaming_ttft']['mean']}s (Min: {summary['streaming_ttft']['min']}s)")
    print(f"Generation Speed (Mean TPS):  {summary['generation_tps']['mean']} tokens/sec")
    print(f"Prompt Processing Speed:      {summary['prompt_eval_tps']['mean']} tokens/sec")
    print("=======================================================\n")
    
    return summary

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--model', default='ayushlm-v1')
    p.add_argument('--iterations', type=int, default=5)
    p.add_argument('--temperature', type=float, default=0.3)
    p.add_argument('--output', type=Path, default=None)
    a = p.parse_args()
    
    try:
        report = run_benchmarks(a.model, a.iterations, a.temperature)
        if a.output:
            a.output.parent.mkdir(parents=True, exist_ok=True)
            a.output.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
            print(f"Benchmark report exported to: {a.output}")
        return 0
    except (HTTPError, URLError) as e:
        print(f"Ollama connection error: {e}. Check that Ollama is running.", file=sys.stderr)
        return 1

if __name__ == '__main__':
    raise SystemExit(main())
