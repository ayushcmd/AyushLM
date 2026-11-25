# 09 — Retrieval-Augmented Generation (RAG) & Context Engineering

> **Focus:** Information retrieval architecture, heading-aware chunking, the Global Subject Anchor problem, topical discrimination, multilingual alias indexing, and context budgeting.

---

## 1. Definition & Motivation

**Retrieval-Augmented Generation (RAG)** is an architecture where an external retrieval system dynamically fetches relevant facts from a knowledge base and injects them into an LLM's prompt context at inference time.

In AyushLM, RAG serves three architectural invariants:
1. **Dynamic Updatability:** Adding or correcting personal knowledge requires zero model retraining or weight fine-tuning.
2. **Deterministic Security Scope:** Access control is enforced at the database level (`WHERE visibility = 'public'`) *before* records enter the context window.
3. **Provable Factual Grounding:** Every generated answer is anchored to verified, cited record IDs.

---

## 2. Heading-Aware Semantic Chunking vs. Naive Fixed-Window Chunking

Many conventional RAG systems slice documents into arbitrary fixed-token windows (e.g., 500 characters with 50-character overlap):

```mermaid
flowchart TD
    subgraph Naive["Naive Fixed-Window Chunking"]
        RawDoc["Markdown Document"] --> Fixed["Split every 500 tokens"]
        Fixed --> Broken["Slices tables mid-row and splits headings from text"]
    end

    subgraph HeadingAware["Heading-Aware Semantic Chunking (AyushLM)"]
        RawDoc2["Markdown Document"] --> AST["Parse Document Tree (H1 > H2 > H3)"]
        AST --> Granular["Preserve complete semantic units: tables intact, heading paths attached"]
    end
```

### 2.1 Why Heading-Aware Chunking is Superior
- **Context Preservation:** Markdown tables (such as semester course lists in `education.md`) are kept intact with their column headers.
- **Hierarchical Pathing:** Every chunk retains its full ancestral breadcrumb:
  `Personal Identity and Philosophy > Basic Identity > Name History`
- **Deterministic Hashing:** Each chunk is fingerprinted with SHA-256 for incremental database synchronization.

---

## 3. The Global Subject Anchor Problem & Topical Discrimination

A major algorithmic discovery emerged during Phase 2 benchmarking of AyushLM:

### 3.1 The Failure Mode
In a general-purpose multi-subject search engine, searching for "Ayush Raj" narrows down millions of web documents to a few relevant pages.  
However, in **AyushLM**, **100% of the knowledge records belong to Ayush Raj**.
- When a user asks: *"What is Ayush Raj's blood group?"*
- Naive retrieval scores the tokens `['ayush', 'raj']` against the alias `Ayush Raj`, awarding +45 points to every record in the database.
- Random records (e.g., projects, education) were retrieved simply because they mentioned Ayush Raj, even though the query had zero relevance to those records!

### 3.2 The Topological Solution: Anchor vs. Topic Separation
AyushLM's `RetrievalEngine` separates tokens into two distinct functional sets:
1. **Subject Anchor Tokens:** `{'ayush', 'raj', 'ayushcmd', 'you', 'your'}`. These identify that the query concerns the platform's persona.
2. **Topical Tokens:** `[t for t in tokens if t not in SUBJECT_ANCHORS]`. (e.g. `['blood', 'group']`, `['college', 'degree']`).

**The Invariant:**
A record is eligible for retrieval **if and only if** at least one topical token matches its tags, title, content, or category synonyms.
If zero topical tokens match, the retrieval engine returns an empty result set ($0$ records).

---

## 4. Multilingual & Cross-Script Alias Matching

Users interact with AyushLM in English, Hindi (Devanagari script), and Hinglish (Latin script transliteration).

```mermaid
flowchart LR
    Devanagari["'आईआईटी पटना' (Hindi)"] --> AliasMatch["Knowledge Aliases Index"]
    LatinScript["'Ayush IIT Patna' (Hinglish)"] --> AliasMatch
    English["'IIT Patna' (English)"] --> AliasMatch
    AliasMatch --> D1Record["education-education (Record Slug)"]
```

- **Unicode NFKC Normalization:** All inputs undergo Normalization Form KC (Compatibility Decomposition followed by Canonical Composition) to standardize combining characters.
- **Phonetic & Romanized Aliases:** Pre-registered aliases in `knowledge_aliases` map variations like `gaane` (songs), `padhai` (studies), and `आईआईटी पटना` to canonical record IDs with maximum scoring priority (+45 to +50 points).

---

## 5. Deterministic Abstention Mechanics

Rather than hoping an LLM will remember to abstain when knowledge is missing, AyushLM implements a **Deterministic Fast-Path**:

```typescript
// Deterministic Abstention Fast-Path
if (parsed.isPersonalQuery && retrievedResults.length === 0) {
  return {
    answer: "I do not have that information about Ayush Raj yet.",
    abstained: true,
    latency_ms: 0.001
  };
}
```

1. **Zero LLM Drift:** The LLM is never invoked, eliminating 100% of hallucinations on unrecorded personal facts.
2. **Sub-Millisecond Response:** Returns in $< 1$ ms instead of waiting 8–10 seconds for model inference.
3. **Zero Operating Cost:** Bypasses model compute entirely, safeguarding scale-to-zero serverless resources.

---

## 6. Phase 5 Precision Hardening (`engine.ts`)
Live Phase 5 testing demonstrated that recall alone is insufficient when unknown queries (`"mother's maiden name"`, `"summer vacation 2024"`, `"personal phone number"`) accidentally hit generic words or negative stubs (`"Phone and other contact details: not established."`). Combining Roman-numeral compounding (`semester i`, `elective i`), strict boundaries for `bank`/`gaming`/`account`, ungrounded marker gating (`UNGROUNDED_MARKER_TOKENS`), and negative contact-stub suppression raised live Suite B retrieval hit rate to `100.0%` and MRR to `0.9674`. See [`plan-docs/21-retrieval-and-context-optimization.md`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/21-retrieval-and-context-optimization.md).
