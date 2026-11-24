# Chapter 07 — Quantization, Memory Architecture & GGUF

## 1. Definition
**Quantization** in deep learning is the mathematical compression technique of mapping continuous or high-precision floating-point weights (e.g. 16-bit FP16 or 32-bit FP32) to discrete, low-bit integer representations (e.g. 4-bit INT4 or 8-bit INT8).

---

## 2. Problem It Solves
Unquantized models require massive memory bandwidth and RAM.
- A 751M parameter model in FP16 requires:
  $$\text{Memory} = 751.63 \times 10^6 \times 2\text{ bytes} \approx 1.50\text{ GB RAM}$$
  plus KV cache and runtime overhead.
- Quantizing to 4-bit integer weights (Q4_K_M) reduces disk and memory footprint to **~522 MB**, allowing seamless execution on resource-constrained hardware (such as an 8 GB RAM laptop or a 1 vCPU Cloud Run container).

---

## 3. How Q4_K_M Quantization Works
In naive uniform quantization, weights are mapped linearly:
$$W_q = \text{round}\left(\frac{W}{S}\right) + Z$$
where $S$ is a scaling factor and $Z$ is a zero-point offset.

However, naive quantization causes accuracy degradation in sensitive layers. The `llama.cpp` project developed **K-Quantization** (e.g., `Q4_K_M`):
- **Blocks & Super-blocks:** Weights are grouped into blocks of 32 or 256 values with independent scales.
- **Mixed Precision ("M" for Medium):**
  - Crucial layers (attention key/value projection, feed-forward output matrices) are assigned higher precision (e.g., 5-bit or 6-bit quantization).
  - Less sensitive layers use 4-bit quantization.
- This preserves perplexity and reasoning capabilities while keeping the average bit-width at ~4.5 bits per weight.

---

## 4. RAM Budgeting for an 8 GB Windows Development Machine

On an 8 GB RAM PC running Windows 11:

```text
Total Physical Memory: 8,192 MB (8.0 GB)
├── Windows OS & Background Daemons: ~3,200 MB
├── VS Code + Antigravity IDE: ~1,500 MB
├── Web Browser (Docs / Search): ~1,500 MB
└── AVAILABLE FOR OLLAMA & LABS: ~1,900 MB
```

### AyushLM Memory Consumption Profile:
- **Base Model Weights in Memory:** ~522 MB
- **KV Cache ($2,048$ context tokens):** ~120 MB
- **Ollama Engine Overhead:** ~150 MB
- **Total Local Inference Footprint:** **~792 MB**

Because 792 MB is well within the 1,900 MB headroom, AyushLM runs with zero swapping, zero page file thrashing, and sub-second CPU inference latency.

---

## 5. The GGUF Format
GGUF is a single-file binary specification engineered for fast memory mapping (`mmap`):
- Tensors are stored aligned to byte boundaries, allowing the OS to map weights directly into RAM without slow parsing.
- Metadata (hyperparameters, vocabulary, context length, architecture) is embedded in the file header.
