# 16 — Applied Cryptography: Entropy, Key Derivation & Constant-Time Verification

> **Focus:** CSPRNG vs PRNG entropy, fast cryptographic digests (SHA-256), Key Derivation Functions (PBKDF2), timing side-channel attacks, and structured credential storage.

---

## 1. Cryptographic Randomness & Entropy

A security system is only as strong as its source of randomness.

### 1.1 PRNG vs CSPRNG
- **Pseudo-Random Number Generators (PRNGs):** (e.g. JavaScript's `Math.random()`). Implemented using deterministic linear congruential generators or algorithms like xorshift128+. Given a few observed outputs, an adversary can reconstruct the internal state and predict every past and future "random" value.
- **Cryptographically Secure Pseudo-Random Number Generators (CSPRNGs):** (e.g. `crypto.getRandomValues()`, `/dev/urandom`, `BCryptGenRandom` on Windows). Harvests true physical system entropy (thermal noise, hardware interrupts, disk I/O timings) and passes it through cryptographic extractors. Meets the **Next-Bit Test**: computationally infeasible to predict bit $n+1$ even with full knowledge of all preceding bits.

### 1.2 Mathematical Entropy
The Shannon entropy $H(X)$ of a discrete random variable $X$ with possible values $\{x_1, \ldots, x_n\}$ is defined as:

$$H(X) = -\sum_{i=1}^{n} P(x_i) \log_2 P(x_i)$$

For an API secret generated from 32 uniform random bytes (256 bits):
$$H(X) = 256 \text{ bits of entropy}$$
Searching the keyspace would require evaluating $2^{256} \approx 1.1579 \times 10^{77}$ combinations, exceeding the estimated number of atoms in the observable universe.

```typescript
// Generating a 256-bit cryptographically secure secret in AyushLM
function generateSecureSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
```

---

## 2. Fast Digests vs Key Derivation Functions (KDFs)

One of the most dangerous developer mistakes is using the same hashing algorithm for human passwords and machine API keys:

```mermaid
flowchart TD
    SecretType["Credential Type"]

    SecretType --> HighEntropy["High-Entropy Machine Secret (API Key: 256 bits)"]
    HighEntropy --> FastHash["Fast Digest: SHA-256"]
    FastHash --> FastResult["Safe: Brute-forcing 2^256 takes billions of years even at 100 GH/s"]

    SecretType --> LowEntropy["Low-Entropy Human Password (e.g. 'Password123!')"]
    LowEntropy --> SlowKDF["Slow KDF: PBKDF2 / Argon2id (100,000+ iterations)"]
    SlowKDF --> SlowResult["Safe: Artificially adds CPU/GPU cost, making brute-force unfeasible"]
```

### 2.1 Why SHA-256 is Appropriate for API Keys
An API key possesses 256 bits of intrinsic mathematical entropy. Because the keyspace cannot be searched via dictionary attacks or precomputed rainbow tables, the hash function needs only to be **one-way (pre-image resistant)** and **collision resistant**:
- **Pre-image Resistance:** Given $y = \text{SHA-256}(x)$, it is computationally infeasible to find $x$.
- **Speed Requirement:** Since API keys are validated on every edge request, the hash function must execute in microseconds (< 0.1 ms).

### 2.2 Why PBKDF2 is Mandatory for Owner Passwords
Human passwords have very low entropy (often < 30 bits). A modern GPU cluster (e.g. 8x NVIDIA RTX 4090) can calculate over **100 billion SHA-256 hashes per second**. A 30-bit password hashed with naive SHA-256 would be cracked in less than a second.

**PBKDF2 (Password-Based Key Derivation Function 2)** addresses this by iteratively applying a pseudo-random function (HMAC-SHA256) $N$ times with a unique cryptographic salt:

$$\text{DerivedKey} = \text{PBKDF2}(\text{PRF}, \text{Password}, \text{Salt}, c, \text{dkLen})$$

Where:
- $c = 100,000$ (iteration count, imposing substantial computational work on attackers).
- $\text{Salt} = 16\text{ random bytes}$ (defeats rainbow tables).
- Runs natively on edge runtimes via the W3C Web Crypto standard:

```typescript
async function derivePasswordKey(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveBits"]
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    256 // 32 bytes
  );

  return new Uint8Array(derived);
}
```

---

## 3. Timing Attacks & Constant-Time Comparisons

### 3.1 The Vulnerability of Naive Equality (`===`)
In standard programming languages, string comparison operators (`===` in JS, `==` in Python, `strcmp` in C) optimize performance through early exit:

```typescript
// VULNERABLE IMPLEMENTATION
function checkSecret(expected: string, actual: string): boolean {
  if (expected.length !== actual.length) return false;
  for (let i = 0; i < expected.length; i++) {
    if (expected[i] !== actual[i]) {
      return false; // EARLY EXIT LEAKS TIMING INFORMATION!
    }
  }
  return true;
}
```
If the first character matches, the loop executes one iteration longer before returning. If the first 5 characters match, it takes 5 iterations longer.  
By sending thousands of requests and measuring response latency with high-precision network timers, an attacker can determine correct characters one by one.

### 3.2 Constant-Time Algorithm
Constant-time comparison executes the exact same number of CPU cycles and memory operations regardless of where differences occur:

```typescript
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}
```
- Bitwise XOR (`^`) yields `0` if characters match and non-zero if they differ.
- Bitwise OR (`|=`) accumulates differences without branching.
- The loop **always** runs the full length of the string.

---

## 4. Structured API Keys & Prefix Indexing

Storing API keys securely requires balancing security (hashing at rest) with database query performance.

### 4.1 The $O(1)$ Lookup Dilemma
If a database stores only `SHA-256(full_key)`, the server cannot look up the record by key without computing the hash and querying an index. However, if keys are hashed with slow KDFs, the server would have to test every user key in the database!

### 4.2 AyushLM's Two-Component Key Design
AyushLM splits credentials into public routing identifiers and private secret material:

```text
       ┌─────────── Public Prefix ───────────┐ ┌──────── Private Secret ────────┐
       aylm   _   live   _   1234567890ab    _ 64-char CSPRNG random hex string
       └┬─┘       └─┬──┘     └─────┬────┘      └──────────────┬───────────────┘
     Product     Env          Public ID               Private Secret
    Namespace  (live/test)   (48-bit hex)              (256-bit hex)
```

1. **Storage in D1:**
   - Column `key_prefix = 'aylm_live_1234567890ab'` (Indexed with B-Tree).
   - Column `key_hash = SHA256(secret)` (Stored hash).
2. **Lookup Operation:**
   - Server extracts `key_prefix` in $O(1)$ and queries `WHERE key_prefix = ?`.
   - SQLite finds the exact row in < 1 ms via index.
   - Server computes `SHA-256(incoming_secret)` and verifies it against `key_hash` using `timingSafeEqual`.
3. **Security Invariant:** Even if the entire D1 database is leaked, an attacker cannot forge API requests because the private secret cannot be derived from its SHA-256 hash.
