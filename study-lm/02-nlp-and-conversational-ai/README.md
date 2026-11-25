# Chapter 02 — Natural Language Processing & Conversational AI

> **Phase 5 Curriculum Chapter** | Track: `study-lm/`
> **Grounded Code:** [`normalizer.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/retrieval/normalizer.ts), [`context.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/context.ts), [`intent.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/intent.ts)

---

## 1. Learning Objectives

By mastering this chapter, you will be able to:
1. Explain Unicode canonical normalization (`NFKC`) and why mixed-script queries (Latin + Devanagari Hindi + Hinglish) fail naive lowercase tokenization.
2. Avoid the **JavaScript `\b` Unicode trap**, where ASCII-only word boundaries fail silently around Devanagari code points (`\u0900-\u097F`).
3. Balance **strict word boundaries** (`bank` $\neq$ `banking`), **morphological inflection stems** (`graduate` $\leftrightarrow$ `graduation`), and **compound phrase preservation** (`semester i`, `elective i`) without causing precision collapse.
4. Design a **stateless bounded conversation state machine** that resolves pronouns (`him`, `those`), strips failed/abstained poison turns, and separates assistant identity (`you`) from human subject identity (`Ayush Raj`).

---

## 2. Core Intuition: Text Is Messy State, Not Clean Strings

Natural human conversation violates nearly every assumption of naive keyword search:
- Users write across scripts (*"AyushLM को किसने develop kiya hai?"*).
- Users rely on discourse continuity (*"What are his technical skills?"* $\rightarrow$ *"Explain those skills in simple language."* $\rightarrow$ *"Summarize that briefly."*).
- Single-character tokens matter semantically in Roman numerals (*"Semester I"* vs *"Semester V"* vs *"Semester IV"*), yet naive `token.length >= 2` filters delete `I` and `V`.
- Negative statements in knowledge bases (*"Phone and other contact details: not established."*) trick naive bag-of-words retrieval into matching unknown attribute queries.

---

## 3. Text Normalization & Multilingual Tokenization Pipeline

```mermaid
flowchart LR
    Raw["Raw User Query"] --> NFKC["Unicode NFKC + Lowercase"]
    NFKC --> Lang["detectLanguage: en / hi / hinglish"]
    Lang --> Compound["Preserve Compounds: semester i..viii, elective i..v"]
    Compound --> Stop["Filter EN + HI + Hinglish Stopwords"]
    Stop --> Mod["Separate Discourse Modifiers (more, else, briefly)"]
    Mod --> Exp["Expand Synonyms & MULTILINGUAL_CONCEPT_MAP"]
```

### 3.1 Unicode Normalization (`NFKC`) & Script Detection
Users on mobile keyboards frequently enter precomposed vs decomposed Unicode characters or compatibility forms (e.g., full-width punctuation or combining diacritics). Running `.normalize('NFKC')` canonicalizes compatibility equivalents before regex matching. Language detection (`detectLanguage()` in [`normalizer.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/retrieval/normalizer.ts)) checks Devanagari block range `[\u0900-\u097F]` and Hinglish vocabulary (`kaise`, `kaun`, `kisne`, `baare`, `mein`, `batao`, `kya`, `hai`, `ke`, `ki`).

### 3.2 The JavaScript `\b` Unicode Trap (Critical Production Bug)
In ECMAScript regular expressions, `\w` is strictly defined as ASCII `[A-Za-z0-9_]` unless full Unicode property escapes are explicitly written carefully. Consequently:

$$\text{\textbackslash b}(\text{superhero}|\text{सुपरहीरो})\text{\textbackslash b}$$

matches `"superhero"` (bounded by `\w` $\leftrightarrow$ `\W`), **but NEVER matches `"सुपरहीरो"`**, because Devanagari characters belong to `\W` and have no `\w \leftrightarrow \W` transition at space boundaries! Phase 5 caught this exact bug live on `d-hi-05` (*"आयुष राज का पसंदीदा सुपरहीरो कौन है?"*) in [`directAnswer.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/directAnswer.ts) and replaced `\b` around Hindi phrases with direct `.includes()` substring/boundary checks.

---

## 4. Morphological Stemming vs. Strict Boundaries vs. Compound Phrases

A robust retrieval tokenizer must solve three opposing constraints simultaneously:

| Constraint Type | Example Failure Observed | AyushLM Phase 5 Mechanism |
|---|---|---|
| **Sub-word False Collisions** | `'bank'` matched `'banking dashboard'`; `'account'` matched `'accountability'`; `'gaming'` matched `'games'` | `STRICT_BOUNDARY_TOKENS` (`bank`, `gaming`, `account`) enforce `\b...\b` with plural-only suffixing `(?:s\|es)?` |
| **Inflectional Recall Loss** | `'expect'` missed `'expected'`; `'graduate'` missed `'graduation'` (`scen-11`) | Controlled English inflection stemming on words $\ge 5$ chars (`graduat(?:e\|es\|ed\|ing\|ion\|ation)?`) |
| **Single-Char Roman Numerals** | `'Semester I'` & `'Elective I'` lost `'i'` & `'v'` under `token.length >= 2` | `tokenize()` pre-scans `(semester\|elective)\s+(i..viii\|1..8)` and emits compound phrase tokens `'semester i'`, `'semester v'`, `'elective i'` |

---

## 5. Discourse Phenomena & Anaphora Resolution

### 5.1 Discourse Modifiers vs. Topical Anchors
When a user asks *"Tell me more about him"* or *"more about ayush"*, words like `more`, `else`, `another`, and `briefly` specify **conversational intent**, NOT content topics. Placing them inside `DISCOURSE_MODIFIERS` prevents retrieval from falsely penalizing biographical records that lack the word `"more"`.

### 5.2 Bounding Stateless Multi-Turn History
In stateless REST APIs (where IndexedDB stores UI history per ADR-005), each completion request transmits the full thread. Forwarding naive `messages[]` straight to a `0.6B` LLM causes **history poisoning**:

$$H_{\text{clean}} = \text{slice}_{-2}\!\Big(\big\{(u_k, a_k) \in \text{Pairs}(M_{\text{client}}) \;\big|\; \neg\text{IsAbstention}(a_k) \wedge \text{Subject}(u_k) \neq \text{assistant} \big\}\Big)$$

Inside [`buildConversationState`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/context.ts):
1. Client-injected `role: "system"` messages are discarded unconditionally.
2. Unpaired orphan user messages (created during interrupted streams) are dropped so old unanswered questions never hijack new turns.
3. Pairs ending in `CANONICAL_ABSTENTION` or `error:` are pruned (`droppedTurnsCount`) so failed turns cannot poison subsequent valid turns.
4. Prior assistant-identity pairs (*"I am AyushLM..."*) are excluded from `boundedHistory` before human RAG turns so Qwen3 does not mimic first-person voice when answering about Ayush Raj.
5. Cross-language English history pairs are cleared when switching into Hindi or Hinglish so `0.6B` does not revert to English phrasing.

---

## 6. Key Formula & Information Retrieval Intuition

Suppose query tokens are partitioned into weak functional modifiers $W$ (`personal`, `own`, `current`, `home`, `group`, `number`) and strong topical tokens $S = T \setminus W$, while ungrounded attribute markers $U$ (`mother`, `maiden`, `vacation`, `travel`, `blood`, `tennis`, `laptop`, `gaming`) denote high-specificity external entities. A candidate chunk $d$ passes retrieval gating iff:

$$\text{Qualifies}(d, q) = \neg\text{BlockedScope}(q) \;\wedge\; \big(S_q = \emptyset \lor \text{AliasHit}(d, q) \lor |S_q \cap d| \ge 1\big) \;\wedge\; \big(U_q = \emptyset \lor |U_q \cap d| \ge 1\big)$$

This single boolean invariant blocked $9/9$ unknown-fact queries in Suite B (`100%` precision) while preserving $100\%$ recall on legitimate paraphrased queries (`b-para-01`, `scen-11`, `scen-12`).

---

## 7. Hands-On Mini Lab

1. Open [`normalizer.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/retrieval/normalizer.ts) and trace `tokenize("Which Elective I course did Ayush select in Semester 5?")`. Confirm it produces `'semester'`, `'elective'`, `'elective i'`, `'semester v'`.
2. Inspect [`intelligence.test.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/tests/intelligence.test.ts) lines verifying mixed-script Hinglish+Devanagari (`"AyushLM को किसने develop kiya hai?"`) and re-run `npm run test --workspace=apps/gateway`.

---

## 8. Concept Check Questions

1. Why does `\bसुपरहीरो\b` silently return `false` in JavaScript `RegExp` even when `"सुपरहीरो"` appears surrounded by whitespace?
2. Why does keeping `CANONICAL_ABSTENTION` turns inside chat history degrade accuracy on the *next* legitimate biographical question in a `0.6B` model?
3. What is the difference between a **discourse modifier** (`more`, `briefly`) and a **weak topical token** (`home`, `number`) during retrieval?
