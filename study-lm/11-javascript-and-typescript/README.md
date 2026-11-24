# 11 — Modern JavaScript, TypeScript & Schema Validation (AyushLM Curriculum)

> **Focus:** TypeScript static typing, structural typing vs nominal typing, runtime schema validation with Zod, repository patterns, asynchronous streams, and edge runtime safety.

---

## 1. Static Type Systems & Structural Typing

JavaScript is dynamically and weakly typed. TypeScript layers a **static type system** over JavaScript, catching class errors, misspelled property accesses, and null pointer exceptions at compile-time before code reaches production.

### 1.1 Structural Subtyping (Duck Typing)
Unlike languages with nominal typing (Java, C++), where type compatibility depends on explicit class inheritance, TypeScript uses **structural typing**:
- If type $A$ has all the properties required by type $B$, then $A$ is assignable to $B$, regardless of how $A$ was declared.

```typescript
interface KnowledgeItem {
  id: string;
  title: string;
}

function printItem(item: KnowledgeItem) {
  console.log(`${item.id}: ${item.title}`);
}

// Valid structural match even without explicit "implements KnowledgeItem"
const record = { id: 'edu-001', title: 'IIT Patna', extraField: true };
printItem(record); // Compiles without error
```

---

## 2. Runtime Schema Validation with Zod

Static types disappear at runtime during compilation (`tsc --noEmit`). When external data enters an application (HTTP requests, raw Markdown frontmatter, JSON files), static types provide **zero runtime safety**.

**Zod** solves this dual-world problem by providing:
1. **Runtime Verification:** Validating shapes, string lengths, enums, and regular expressions dynamically.
2. **Static Type Inference:** Automatically generating TypeScript types from runtime schemas without duplicating definitions.

```typescript
import { z } from 'zod';

// Runtime Zod Schema
export const KnowledgeRecordSchema = z.object({
  id: z.string().min(1),
  heading_path: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  visibility: z.enum(['public', 'private']).default('public'),
  version: z.number().int().positive().default(1),
});

// Statically Inferred TypeScript Type (zero code duplication)
export type KnowledgeRecord = z.infer<typeof KnowledgeRecordSchema>;
```

If an external caller sends `{ visibility: "secret" }`, Zod rejects the payload with a structured validation error before database execution occurs, preventing corrupt data states.

---

## 3. The Repository Pattern in Gateway Architecture

The **Repository Pattern** abstracts database persistence behind an interface, decoupling domain logic (retrieval, scoring, sanitization) from physical SQL execution:

```mermaid
flowchart LR
    API["API Route (Hono)"]
    Service["Retrieval Engine"]
    Repo["Database Interface"]
    D1["Cloudflare D1 / SQLite"]

    API --> Service
    Service --> Repo
    Repo --> D1
```

Benefits in AyushLM:
- **Testability:** Unit tests mock the repository using in-memory arrays or SQLite instances without spinning up remote cloud databases.
- **Portability:** Switching from local D1 SQLite to remote Cloudflare D1 or PostgreSQL requires zero changes to retrieval or ranking algorithms.
