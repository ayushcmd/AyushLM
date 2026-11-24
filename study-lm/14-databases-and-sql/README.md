# 14 — Relational Databases, SQL & Edge Storage (AyushLM Curriculum)

> **Focus:** Relational Database Management Systems (RDBMS), SQLite internal architecture, B-Tree indexing, prepared statements, and ACID guarantees in serverless edge architectures.

---

## 1. Relational Database Foundations & RDBMS Architecture

A **Relational Database Management System (RDBMS)** stores structured data in tables (relations) comprising rows (tuples) and columns (attributes), enforcing mathematical relational algebra.

```mermaid
flowchart TD
    SQL["SQL Query: SELECT title FROM records WHERE category = 'education'"]
    Parser["1. SQL Parser & Lexer (Abstract Syntax Tree)"]
    Planner["2. Query Optimizer & Planner (Cost-based execution plan)"]
    BTree["3. B-Tree Storage Engine (Page-based disk/WAL I/O)"]
    Memory["4. Buffer Pool & Pager Cache"]
    Disk[("5. Persistent Storage (.sqlite / D1 Engine)")]

    SQL --> Parser
    Parser --> Planner
    Planner --> BTree
    BTree <--> Memory
    Memory <--> Disk
```

### 1.1 The SQLite Architecture
SQLite is the world's most deployed database engine. Unlike client-server databases (e.g., PostgreSQL, MySQL) that require network sockets and separate server processes, SQLite is **in-process**:
- The database engine is compiled directly into the application process.
- Zero network hops: reads and writes execute via direct memory and disk page operations.
- Single-writer, multi-reader architecture governed by Write-Ahead Logging (WAL).

---

## 2. B-Tree Data Structures & Indexing Math

SQLite organizes both tables and indexes using **B-Trees** (specifically $B^+$-Trees for table data and B-Trees for indexes).

### 2.1 Search Complexity
In an unindexed table of $N$ rows, finding a record requires a linear table scan:
$$\mathcal{O}(N)$$

With an index over column $X$, SQLite creates a balanced search tree of order $M$. The height of the B-Tree is:
$$h \le \left\lceil \log_{\lceil M/2 \rceil} \left( \frac{N + 1}{2} \right) \right\rceil$$

Searching for a key requires at most $h$ disk page reads:
$$\mathcal{O}(\log_M N)$$

For a table with $N = 100,000$ records and page capacity $M = 100$, search requires $\approx 3$ page visits rather than 100,000 row inspections.

### 2.2 Index Design in AyushLM
In AyushLM's `0001_initial_knowledge_schema.sql`, composite and single-column indexes are strictly defined on query path attributes:
```sql
CREATE INDEX IF NOT EXISTS idx_records_visibility ON knowledge_records(visibility);
CREATE INDEX IF NOT EXISTS idx_records_vis_cat ON knowledge_records(visibility, category);
CREATE INDEX IF NOT EXISTS idx_tags_tag ON knowledge_tags(tag);
CREATE INDEX IF NOT EXISTS idx_aliases_alias ON knowledge_aliases(alias);
```
- Composite index `(visibility, category)` allows the query planner to satisfy `WHERE visibility = 'public' AND category = 'education'` in a single contiguous index range scan.

---

## 3. ACID Guarantees & Transaction States

Relational reliability is defined by the four ACID invariants:

1. **Atomicity:** All statements inside `BEGIN TRANSACTION` ... `COMMIT` execute completely or roll back entirely. If a migration fails mid-way (e.g., a foreign key failure), the database returns to its clean prior state.
2. **Consistency:** Database transitions only between valid states conforming to declared schema constraints (`CHECK`, `NOT NULL`, `FOREIGN KEY`, `UNIQUE`).
3. **Isolation:** Concurrent reads do not observe partial, uncommitted writes. SQLite WAL mode provides serializable snapshot isolation.
4. **Durability:** Once committed, transactions survive system crashes or process terminations through disk-flushed write-ahead logs.

---

## 4. Prepared Statements & SQL Injection Immunity

### 4.1 How SQL Injection Occurs
When SQL queries are constructed by naive string concatenation:
```typescript
// INSECURE VULNERABILITY: Never use in production!
const sql = `SELECT * FROM knowledge_records WHERE category = '${userInput}'`;
```
An attacker inputting `' OR '1'='1` alters the Abstract Syntax Tree (AST), turning a filtered query into a full-table data exfiltration.

### 4.2 Prepared Statement Compilation
Prepared statements separate SQL compilation from data binding:
```typescript
// SECURE: Parameterized Prepared Statement
const stmt = db.prepare("SELECT * FROM knowledge_records WHERE visibility = 'public' AND category = ?");
const records = await stmt.bind(userCategory).all();
```
1. **Compilation Phase:** The database compiles the SQL string into an immutable opcode bytecode program.
2. **Binding Phase:** The parameter is supplied as raw literal values. Even if the parameter contains single quotes, SQL keywords, or semicolons, it is treated strictly as data, mathematically eliminating SQL injection.

---

## 5. Relational Normalization vs. RAG Inverted Indexes

| Normalization Level | Description | Role in Knowledge Engine |
| :--- | :--- | :--- |
| **First Normal Form (1NF)** | Atomic column values; no repeating groups. | Normalized `knowledge_tags` and `knowledge_aliases` tables instead of unstructured comma-separated strings. |
| **Second Normal Form (2NF)** | All non-key attributes fully dependent on primary key. | Chunks mapped cleanly to `knowledge_records` with dedicated `id`. |
| **Third Normal Form (3NF)** | No transitive dependencies; non-key attributes depend only on PK. | Source file metadata segregated into `knowledge_sources`, referenced via foreign keys. |

In modern AI architectures, relational normalization enables **exact keyword and entity indexing**, which acts as a precision filter prior to LLM context ingestion.
