# Chapter 23 — Git Internals, Repository Governance & Conventional Commits

## 1. Definition
**Git** is a distributed, content-addressable version control system that models project history as a Directed Acyclic Graph (DAG) of cryptographic snapshots.

---

## 2. Git Internals: Objects & References
Underneath the `.git/` folder, Git stores all data as objects named by their SHA-1/SHA-256 hash:
- **Blob:** Stores raw file contents (code, text) without filenames or directory structure.
- **Tree:** Represents a directory; maps filenames and permissions to blob or sub-tree hashes.
- **Commit:** Points to a root tree hash, records parent commit hashes, author/committer metadata, timestamp, and commit message.
- **Tag:** An annotated reference pointing to a specific commit.

---

## 3. The Three Trees of Git
1. **Working Directory:** The actual files on your filesystem where you edit code.
2. **Staging Index (`index`):** The proposed next commit snapshot. Files are placed here via `git add`.
3. **HEAD (`repository`):** The latest committed snapshot on the active branch.

---

## 4. Conventional Commits Standard
AyushLM strictly adheres to the Conventional Commits specification:
```text
<type>(<optional scope>): <imperative description>
```

### Allowed Types:
- `feat`: A new user- or developer-facing feature.
- `fix`: A bug fix or security patch.
- `docs`: Documentation changes only (`plan-docs/`, `study-lm/`, `README.md`).
- `test`: Adding or correcting unit/integration tests.
- `refactor`: Code change that neither fixes a bug nor adds a feature.
- `chore`: Build process, tooling, dependency updates, or repo setup.
- `ci`: Changes to CI/CD workflows and automated scripts.

---

## 5. Branching Strategy for AyushLM
```mermaid
gitGraph
   commit id: "chore: initialize AyushLM repository" tag: "initial"
   branch feat/local-inference
   checkout feat/local-inference
   commit id: "feat(model): build ayushlm-v1 modelfile"
   commit id: "test(inference): verify think:false controls"
   checkout main
   merge feat/local-inference id: "merge PR #1"
   branch feat/knowledge-retrieval
   checkout feat/knowledge-retrieval
   commit id: "feat(rag): add scoped retrieval engine"
```

1. **Initial Foundation:** Initial commit committed directly on `main`.
2. **Subsequent Features:** All subsequent features developed in isolated branches branched from `main`.
3. **Merge via PR:** Tested and verified feature branches merged cleanly into `main`.
