# Phase 5: Retrieval and Context Engineering Optimization

- **Document ID:** `plan-docs/21-retrieval-and-context-optimization.md`
- **Phase:** Phase 5 — Hybrid Intelligence Engine
- **Date:** 2026-11-25
- **Code Modules:** `apps/gateway/src/retrieval/{normalizer,engine,context}.ts`, `apps/gateway/src/intelligence/{context,prompt}.ts`

---

## 1. Normalization & Multilingual Tokenization (`normalizer.ts`)

1. **Unicode Normalization:** Input queries pass through `normalizeText()` applying `NFKC` normalization, lowercasing, punctuation stripping, and Hindi/Hinglish stopword removal (`STOPWORDS`).
2. **Discourse Modifier Separation:** Words such as `more`, `else`, `another`, `briefly`, `simply` are kept in `DISCOURSE_MODIFIERS` so conversational follow-ups (`"more about ayush"`) never penalize exact keyword intersections.
3. **Hindi & Hinglish Concept Expansion (`MULTILINGUAL_CONCEPT_MAP`):** Translates Devanagari and Hinglish terms (e.g., `सुपरहीरो` -> `['superhero', 'batman']`, `कौशल` -> `['skills', 'technical']`, `परियोजना` -> `['projects']`, `पसंदीदा` -> `['favourite', 'favorite']`, `शिक्षा`/`पढ़ाई` -> `['education', 'college', 'degree']`) into English retrieval anchors alongside native script matching.
4. **Roman Numeral & Numeric Curriculum Compounding (`tokenize`):** Because standard `token.length >= 2` filtering drops `I` and `V`, `tokenize()` extracts `semester (i|ii|iii|iv|v|vi|vii|viii|1..8)` and `elective (i..v|1..5)`, mapping Arabic numerals to Roman (`ROMAN_MAP`) and appending exact compound phrases (`semester i`, `semester v`, `elective i`).

---

## 2. IDF-Weighted Retrieval & Precision Guards (`engine.ts`)

| Guard Mechanism | Targeted Defect | Implementation Logic |
|---|---|---|
| **Parameterized SQL Scope Filter** | Safe SQLite/D1 binding | Bound `?` placeholders for `visibility` & `status='active'` (`SELECT ... WHERE visibility IN (?, ...) AND status = 'active'`) |
| **Strict Word Boundaries + Inflections** | `'bank'` matching `'banking'`, `'account'` matching `'accountability'`, `'expect'` missing `'expected'` | `matchesWordOrSubstring()` enforces `\b...\b` for all ASCII tokens (`STRICT_BOUNDARY_TOKENS` for `bank`/`gaming`/`account` + multi-word compounds) and controlled English stems for `>= 5` char tokens (`graduate`->`graduation`) |
| **Weak Modifier Filtering (`WEAK_TOPICAL_TOKENS`)** | Generic words (`personal`, `current`, `own`, `home`, `group`, `number`, `handle`, `2024`, `play`) triggering false RAG hits | `strongTopicalTokens` requires `>= 1` non-weak token match before a chunk qualifies |
| **Ungrounded Attribute Marker Check** | `"mother's maiden name"` hitting `'name'`; `"summer vacation"` hitting `'Summer Industry Project'` | `UNGROUNDED_MARKER_TOKENS` rejects any chunk if a query specifies an explicit relation/travel/device/sport marker (`mother`, `maiden`, `vacation`, `travel`, `blood`, `tennis`, `laptop`, `gaming`, `instagram`) that fails to appear in the chunk |
| **Negative Contact Placeholder Masking** | `"What is his personal phone number?"` hitting `"- Phone and other contact details: not established."` | Strips the negative stub sentence before scoring `phone`/`mobile`/`whatsapp`-only queries -> routes cleanly to `ROUTE_D_ABSTENTION` |
| **Public School-Marks Disclosure Guard** | `10` / `12` / `CBSE` leaking public `karma` / `2024` records | `options.explicitSchoolMarksRequested && !visSet.has('private')` forces `hasTopicalMatch = false` -> deterministic `ROUTE_D_ABSTENTION` |
| **Meta-Rule Chunk Suppression** | `technical-source-and-llm-handling-rules` wasting 0.6B prompt tokens | Excluded unless `options.includeMetaRules` is explicitly triggered |

---

## 3. Bounded Context & Prompt Budget Control

1. **Focused `retrievalLimit` Allocation (`router.ts`):**
   - `1` record for `personal_technical_skills`, `followup_simplify`, `followup_summarize` (`technical_skills`), explicit single-semester education queries, and named project `followup_comparison`.
   - `4` records for broad portfolio `personal_projects`.
   - `3` records for multi-aspect `personal_overview` and general personal synthesis.
2. **Token Ceiling (`retrieval/context.ts`):** Enforces a hard `850`-token (`950` for portfolio projects) `<facts>` ceiling inside Qwen3 0.6B's `2048`-token context window, reserving ample room for system rules, `<= 2` bounded history turns, and up to `216` completion tokens.
3. **Clean Delimiter Hygiene:** Wraps chunks in neutral `<facts>` / `Reference Notes about Ayush Raj:` text instead of `"JSON array"`, preventing the small model from emitting `"based on the JSON array above"` self-references.
4. **Live Result:** Suite B retrieval reached **100.0% hit rate** and **0.9674 MRR** across 60 cases, with 9/9 unknown queries cleanly hitting `ROUTE_D_ABSTENTION` (`50–102 ms`).
