# ADR-008: Structured API Key Lifecycle and Cryptographic Hashing Strategy

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** API Security, Credential Management & Distributed Authentication

---

## 1. Context & Problem Statement
AyushLM V1.0 operates as a centralized personal intelligence platform serving multiple downstream clients: Ayush Raj's portfolio website, personal developer tools, mobile shortcuts, and third-party integrations.

Each client application requires authenticated access with differentiated permissions and isolated rate limits. Storing API keys naively presents significant risks:
1. **Accidental Exposure:** Developers might commit API keys to public repositories or print them in debug logs.
2. **Database Compromise:** Storing plaintext keys in Cloudflare D1 would allow any database snapshot leak to compromise all connected applications.
3. **Lookup Latency:** Hashing the entire API key with slow hashing algorithms (e.g. bcrypt) would require checking every row in the database on every HTTP request, crippling API throughput.
4. **Secret Scanning Compatibility:** Unstructured random strings cannot be caught easily by automated secret-detection scanners (e.g., GitHub Secret Scanning).

---

## 2. Decision
We implement a **Structured, Scannable, Two-Component API Key Architecture**:

1. **Standardized Key Format:**
   ```text
   aylm_<env>_<keyId>_<secret>
   ```
   - `aylm`: Product namespace prefix, instantly recognizable by security scanners and grep.
   - `<env>`: Environment discriminator (`live` or `test`).
   - `<keyId>`: 12-character hexadecimal public identifier (48 bits of entropy) derived from CSPRNG.
   - `<secret>`: 64-character hexadecimal private secret (256 bits of entropy) generated using `crypto.getRandomValues`.

2. **Zero Plaintext Storage:**
   - The full API key is displayed **exactly once** upon creation (`POST /v1/admin/api-keys`).
   - The database table `api_keys` stores:
     - `key_prefix`: `aylm_<env>_<keyId>` (Indexed column).
     - `key_hash`: The SHA-256 cryptographic digest of the private `<secret>` component.

3. **$O(1)$ Indexed Verification Flow:**
   - Incoming requests provide `Authorization: Bearer aylm_live_...`.
   - The gateway parses the key into `prefix` and `secret`.
   - The gateway queries D1 by indexed `key_prefix`:
     ```sql
     SELECT id, key_hash, scopes, rate_limit, is_active, expires_at 
     FROM api_keys WHERE key_prefix = ? AND is_active = 1;
     ```
   - If found, it computes `SHA-256(secret)` and validates it against `key_hash` using constant-time comparison (`crypto.subtle` / `timingSafeEqual`).
   - If valid and unexpired, the key context is attached to the request.

4. **Lifecycle Operations:**
   - **Revocation:** `POST /v1/admin/api-keys/:id/revoke` sets `is_active = 0` immediately.
   - **Rotation:** `POST /v1/admin/api-keys/:id/rotate` atomically revokes the previous key and issues a new key inheriting the exact metadata, client label, and scopes.

---

## 3. Consequences

### Positive
- **High Performance:** D1 lookup completes in milliseconds via indexed B-Tree search on `key_prefix`, avoiding table scans.
- **Zero Leak Vulnerability:** Database read breaches do not disclose valid API credentials because the secret is protected by irreversible SHA-256 hashing.
- **Timing-Attack Resistance:** Verification uses constant-time byte comparisons to prevent timing side-channel attacks.
- **Secret Scanning Ready:** The `aylm_` prefix enables GitHub and CI/CD tools to flag accidental commits immediately.

### Negative / Trade-offs
- **One-Time Recovery:** If an API consumer misplaces their secret key, it cannot be retrieved from the server; a key rotation must be performed.
- **Prefix Disclosure:** The prefix is visible in logs and requests, requiring strict separation between the prefix identifier and the cryptographic secret.
