# 20 — Browser Storage Architecture: Cookies, LocalStorage & IndexedDB

> **Focus:** Web storage mechanisms, main-thread blocking vs asynchronous persistence, Structured Clone Algorithm, IndexedDB schema design for chat history, and storage eviction defense.

---

## 1. The Landscape of Browser Storage

Modern web applications have multiple browser-managed storage engines. Selecting the wrong storage tier can degrade UI performance, create privacy vulnerabilities, or lead to catastrophic data loss:

| Dimension | Cookies | LocalStorage | SessionStorage | IndexedDB |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Purpose** | Session Auth / State | Small Key-Value Config | Single-Tab Temporary | **Rich Structured Database** |
| **Typical Capacity** | $\approx 4\text{ KB}$ | $\approx 5\text{ MB}$ | $\approx 5\text{ MB}$ | **Hundreds of MBs – GBs** |
| **Execution Model** | Synchronous | **Synchronous (Blocking!)**| **Synchronous (Blocking!)**| **Asynchronous (Non-blocking)**|
| **Supported Types** | Plaintext Strings | Plaintext Strings | Plaintext Strings | **Objects, Blobs, Buffers** |
| **Transmitted to Server**| **Yes (Every HTTP Req)** | No (Client only) | No (Client only) | **No (Client only)** |
| **Indexing & Querying** | None | None (Key lookup only) | None (Key lookup only) | **B-Tree Indexes & Cursors** |
| **AyushLM Role** | Owner Session Cookie | Theme / UI Preferences | Volatile filters | **Local Chat Threads & Logs** |

---

## 2. The Main-Thread Bottleneck: Why LocalStorage Fails for Chat History

Many naive AI chat interfaces serialize their entire message history array into `localStorage.setItem('chat_history', JSON.stringify(messages))`.

### 2.1 The Synchronous UI Frame Drop
JavaScript execution on the web is single-threaded. When an application writes to `localStorage`:
1. `JSON.stringify()` runs synchronously, serializing megabytes of message objects.
2. The browser halts the JavaScript event loop and performs synchronous disk I/O.
3. **The Consequence:** During rapid token streaming (30–60 tokens/sec), repeated writes cause the UI to stutter, drop animation frames (from 60 FPS down to 10 FPS), and lock user input.

### 2.2 Quota Exhaustion
Because `localStorage` caps storage at approximately $5\text{ MB}$ per origin, a user with multiple detailed technical conversations containing code blocks will encounter `QuotaExceededError` crashes within a few days of active use.

---

## 3. IndexedDB Architecture & Mechanics

**IndexedDB** is an asynchronous, transactional, object-oriented database embedded directly within modern web browsers.

```mermaid
flowchart TD
    subgraph BrowserApp["Client Web Application (Main Thread)"]
        ChatUI["React / Svelte Chat UI"]
        IDBLayer["IndexedDB Storage Adapter"]
    end

    subgraph BrowserEngine["Browser Background Thread (IndexedDB)"]
        DB["ayushlm_chat_v1 (Database)"]
        StoreConv["conversations (Object Store)"]
        StoreMsg["messages (Object Store)"]
        IndexTime["idx_timestamp (B-Tree Index)"]
        IndexThread["idx_conversationId (B-Tree Index)"]
    end

    ChatUI -->|Non-blocking async call| IDBLayer
    IDBLayer -->|IDBTransaction (readwrite)| DB
    DB --> StoreConv
    DB --> StoreMsg
    StoreMsg --> IndexTime
    StoreMsg --> IndexThread
```

### 3.1 Key Architectural Strengths
1. **Asynchronous Non-Blocking Execution:** All disk reads and writes occur on browser background threads via the DOM event loop or Promise wrappers. The main rendering thread remains silky smooth at 60 FPS.
2. **Structured Clone Algorithm:** Supports direct storage of complex nested JavaScript objects, dates, binary `Uint8Array` buffers, and images without manual JSON string serialization.
3. **Transactional ACID Guarantees:** Database modifications are enclosed within `IDBTransaction`. If a write fails midway, all related operations are automatically rolled back, preventing corrupted chat state.
4. **Secondary B-Tree Indexes:** Queries like "fetch all messages for conversation $X$ sorted by timestamp" execute in sub-millisecond time using indexed cursors.

---

## 4. Production Schema Design for AyushLM

In accordance with [ADR-005](../plan-docs/decisions/005-local-conversation-storage-architecture.md), all user conversation threads and message logs are stored strictly on the client side in IndexedDB:

### 4.1 Database Specification
- **Database Name:** `ayushlm_chat_v1`
- **Schema Version:** `1`

#### Object Store 1: `conversations`
- **Primary Key:** `id` (`string`, UUID v4)
- **Fields:**
  - `id`: Unique thread identifier.
  - `title`: Auto-generated or user-assigned thread summary.
  - `namespace`: Client session partition (`'guest' | 'owner'`).
  - `createdAt`: Unix epoch timestamp in milliseconds.
  - `updatedAt`: Unix epoch timestamp of the latest message (for sorting sidebar threads).
  - `isPinned`: Numeric flag (0 or 1) for pinned conversations.
  - `model`: Target inference model ID (`ayushlm-v1`).
- **Indexes:**
  - `idx_updatedAt`: Keypath `updatedAt` (Descending order for sidebar list).
  - `idx_namespace`: Keypath `namespace` (For strict tenant isolation).
  - `idx_isPinned`: Keypath `isPinned`.

#### Object Store 2: `messages`
- **Primary Key:** `id` (`string`, UUID v4)
- **Fields:**
  - `id`: Message identifier.
  - `conversationId`: Foreign reference to parent conversation.
  - `role`: `'user' | 'assistant' | 'system'`.
  - `content`: Plaintext or Markdown content.
  - `citations`: Array of retrieved knowledge record IDs and titles.
  - `createdAt`: Unix epoch timestamp in milliseconds.
  - `latencyMs`: Measured end-to-end response latency.
  - `tokenCount`: Prompt and completion token statistics.
- **Indexes:**
  - `idx_conversationId`: Keypath `conversationId` (For fast thread loading).
  - `idx_createdAt`: Keypath `createdAt`.

> [!NOTE]
> The verified production implementation is located in [`apps/web/src/storage/db.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web/src/storage/db.ts) using the typed `idb` wrapper. Comprehensive unit tests covering namespace isolation, cascading deletion, and export/import are validated in [`apps/web/tests/storage.test.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web/tests/storage.test.ts).

### 4.2 Implementation Pattern (Promise-Wrapped IDB)
```typescript
export class LocalChatStore {
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open("ayushlm_chat_v1", 1);

      request.onupgradeneeded = (event) => {
        const db = request.result;
        
        // Create conversations store
        const convStore = db.createObjectStore("conversations", { keyPath: "id" });
        convStore.createIndex("idx_updatedAt", "updatedAt", { unique: false });
        convStore.createIndex("idx_isPinned", "isPinned", { unique: false });

        // Create messages store
        const msgStore = db.createObjectStore("messages", { keyPath: "id" });
        msgStore.createIndex("idx_conversationId", "conversationId", { unique: false });
        msgStore.createIndex("idx_timestamp", "timestamp", { unique: false });
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async saveMessage(msg: MessageRecord): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(["conversations", "messages"], "readwrite");
    
    // Save message
    tx.objectStore("messages").put(msg);

    // Update conversation updatedAt timestamp
    const convStore = tx.objectStore("conversations");
    const getReq = convStore.get(msg.conversationId);
    getReq.onsuccess = () => {
      if (getReq.result) {
        getReq.result.updatedAt = new Date().toISOString();
        convStore.put(getReq.result);
      }
    };

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
```

---

## 5. Storage Persistence & Eviction Defense

Modern mobile and desktop browsers (especially Safari iOS and Chrome on Android) automatically prune origin storage when local disk space runs low.

### 5.1 Best-Effort vs Persistent Storage
- **Best-Effort (Default):** The browser may evict IndexedDB records without user consent if device storage is depleted.
- **Persistent Storage:** The browser grants an eviction immunity shield. Storage is never wiped unless explicitly requested by the user in browser site settings.

### 5.2 Requesting Persistence via the Storage API
AyushLM's frontend proactively requests persistent storage and monitors available capacity:

```typescript
export async function ensureDurableStorage(): Promise<boolean> {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persisted();
    if (!isPersisted) {
      const granted = await navigator.storage.persist();
      console.log(`[Storage] Persistent storage granted: ${granted}`);
      return granted;
    }
    return true;
  }
  return false;
}

export async function checkStorageQuota(): Promise<{ usedMB: number; totalMB: number }> {
  if (navigator.storage && navigator.storage.estimate) {
    const { usage, quota } = await navigator.storage.estimate();
    return {
      usedMB: Math.round((usage || 0) / (1024 * 1024)),
      totalMB: Math.round((quota || 0) / (1024 * 1024))
    };
  }
  return { usedMB: 0, totalMB: 0 };
}
```
