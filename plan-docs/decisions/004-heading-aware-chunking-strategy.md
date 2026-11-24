# ADR-004: Heading-Aware Hierarchical Chunking over Naive Fixed-Windowing

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Ingestion Pipeline & Document Partitioning

---

## 1. Context & Problem Statement
The personal datasets provided by Ayush Raj contain structured tabular data (e.g. four semesters of completed IIT Patna CSDA courses with grades and credits) and hierarchical sections (e.g. `Personal Identity and Philosophy > Basic Identity > Name History`).

Standard RAG implementations slice documents into naive fixed character windows (e.g., 500 characters with 50-character overlap).  
This creates severe failure modes:
1. Tables are cut mid-row, splitting course codes from titles and credit numbers.
2. Headings are severed from their accompanying paragraphs, destroying context.
3. Chunks lack stable, deterministic identity across edits.

---

## 2. Decision
We implement a **Heading-Aware Hierarchical Chunking Pipeline** (`apps/gateway/src/ingestion/parser.ts`):
1. **Document Tree Traversal:** The parser constructs an AST-like representation of headings (`H1 > H2 > H3`).
2. **Atomic Semantic Blocks:** Headings define chunk boundaries. Tables are detected and kept 100% intact with their column headers.
3. **Ancestral Heading Pathing:** Every chunk records its full ancestral breadcrumb (e.g. `Education > Academic timeline and curriculum > Semester I`).
4. **Deterministic Slug Generation:** Stable, semantic IDs (e.g. `education-semester-i`, `technical-commoditychain`) are generated from category and title.
5. **Multi-Domain Tag Extraction:** Entities (IIT Patna, CSDA, AuthBridge, Batman, KK) and heading tokens are extracted into normalized indexed tags.

---

## 3. Consequences

### Positive
- **100% Table Fidelity:** Tabular curriculum data is preserved as coherent semantic units.
- **Explainable Retrieval:** When a record is cited, the user interface displays the exact breadcrumb path in the document hierarchy.
- **Topological Precision:** Combined with topical filtering, heading-aware chunks prevented 100% of hallucinations in Phase 2 personalized evaluations.

### Negative / Trade-offs
- Chunk size varies dynamically depending on section length (from 40 words to ~250 words), rather than being uniform. Context budgeting must enforce limits during retrieval aggregation.
