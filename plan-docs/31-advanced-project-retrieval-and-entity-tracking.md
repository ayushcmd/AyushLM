# 31 — Dynamic Project Retrieval & Non-Repeating Entity Tracking

> **Phase:** Phase 5B — Multi-Model Intelligence & Groq Integration  
> **Primary Source Files:** [projectInventory.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/projectInventory.ts), [conversationState.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/conversationState.ts), [intent.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/intent.ts)

---

## 1. Resolving `Failure A` & `Failure B`

1. **`Failure A` (*"I want in points of his projects detailed summary"*):**
   - Previously, `followup_summarize` fired whenever `'his'` + `'summary'` appeared, overriding `personal_projects` and returning a generic 2-sentence biography overview, while `directAnswer.ts` capped results at 4 truncated snippets.
   - **Fix:** Blocked `followup_summarize` when domain nouns (`projects`, `skills`, `courses`) or `detailPreference === 'detailed'` appear, and delegated portfolio overviews to `buildDynamicProjectsAnswer()`.
2. **`Failure B` (*"what about other projects"*):**
   - Because `'Ayush'` or `'his'` did not appear, the follow-up fell through to general LLM inference and fabricated fake Apache Kafka / TensorFlow projects.
   - **Fix:** Added explicit `wantsOtherProjects` and `hasOrdinalProjectRef` detection (`intent.ts`), full untruncated assistant turn entity tracking (`conversationState.ts`), and `mentionedProjectIds` exclusion (`projectInventory.ts`).

---

## 2. Dynamic Cloudflare D1 Portfolio Architecture

`loadAuthorizedProjects()` queries Cloudflare D1 dynamically (`visibility IN (...) AND status = 'active'`), separating:
- **Flagship Projects (`13` records):** Under `Projects > ...` (e.g., `CommodityChain`, `Dollar Hegemony`, `CargoVision AI`, `Open Workers`, `Cloud Monitor`, `PDFKholo`, `FitoGlobe`, `NetTracker`, `Way to Doomsday`, `India Banking Dashboard`, `India Crime Analytics`, `AQI PowerBI Dashboard`, `Animal welfare capstone`).
- **Additional Repositories & Tools (`25` records):** Under `Additional projects and documentation repositories > ...` (totaling **38** active verified project records in D1).

On Turn 1, all `13` flagship projects are summarized in numbered detailed points alongside an invitation cue without leaking unpresented titles into history matching. On Turn 2 (*"what about other projects"*), the `25` additional repositories render cleanly without duplication. On Turn 3 (*"any remaining projects left?"*), AyushLM confirms honestly that all `38` verified projects have been covered. Ordinal queries (*"Explain the second project technically"*) resolve the ordered list directly (`#2 -> Dollar Hegemony`).
