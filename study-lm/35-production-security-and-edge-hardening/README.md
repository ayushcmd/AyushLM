# Chapter 35 — Production Security & Edge Perimeter Hardening

> **Phase 7 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [auth/owner.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/auth/owner.ts), [middleware/csrf.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/middleware/csrf.ts), [middleware/rateLimit.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/middleware/rateLimit.ts), [scripts/setup_owner_password.cjs](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/scripts/setup_owner_password.cjs)

---

## 1. The Edge Security Model

In traditional web applications, security controls run inside persistent containerized servers (Node.js/Express, Spring, Django).

In modern edge architectures, security runs in **Cloudflare Worker V8 Isolates**:
- Requests are evaluated at edge data centers closest to the client.
- Attacks (DDoS, credential stuffing, prompt injection) are blocked before reaching databases or LLM providers.
- Strict CPU limits (10 ms per request on Free Tier) require high cryptographic efficiency.

```text
  Internet Client (Browser / Bot / API Consumer)
                         │
                         ▼
  ┌─────────────────────────────────────────────────────────────┐
  │ Cloudflare Edge Perimeter (V8 Isolate)                      │
  │ 1. Origin & CSRF Validation (X-Forwarded-Host aware)        │
  │ 2. Sliding-Window Rate Limiting (D1 Atomic Counting)        │
  │ 3. API Key Constant-Time Verification (timingSafeEqual)     │
  │ 4. Owner Session Cookie Decryption (HttpOnly, Secure, Lax)  │
  │ 5. Input Sanitization & Adversarial Prompt Scrubber         │
  └──────────────────────────────┬──────────────────────────────┘
                                 │
                                 ▼
                     Authorized Knowledge Core
```

---

## 2. PBKDF2-HMAC-SHA512 & Worker CPU Limits

Storing passwords securely requires adaptive cryptographic key derivation functions that resist GPU brute-force attacks.

### Why PBKDF2-HMAC-SHA512?
- **Standardized:** Supported natively by Web Cryptography API (`crypto.subtle`) across browsers and edge runtimes.
- **Off-CPU Execution:** Web Crypto offloads PBKDF2 iterations to the underlying runtime engine, allowing 100,000 iterations to execute within **1.2–3.5 ms** of actual Worker CPU time, well under the 10 ms Free Tier ceiling.
- **Parameters:**
  $$\text{Key} = \text{PBKDF2}(\text{HMAC-SHA512}, \text{Password}, \text{Salt}, \text{iterations}=100,000, \text{length}=64\text{ bytes})$$

### Constant-Time Verification:
To prevent side-channel timing attacks, hash comparisons use constant-time equality checks (`timingSafeEqual`):
```typescript
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let c = 0;
  for (let i = 0; i < a.length; i++) {
    c |= a[i] ^ b[i];
  }
  return c === 0;
}
```

---

## 3. Defense Against Cross-Site Request Forgery (CSRF)

Because the owner Studio uses cookies for authentication, the gateway enforces strict CSRF verification:

### Three-Point Origin Verification:
1. **Direct Domain Match:** Verifies that the incoming `Origin` or `Referer` header matches `https://ayushlm.pages.dev` or `localhost`.
2. **Reverse Proxy Header Inspection:** When running behind Cloudflare Pages Functions, incoming requests carry `X-Forwarded-Host: ayushlm.pages.dev`. The CSRF middleware inspects this header to permit legitimate same-origin proxy calls while rejecting cross-site attacks.
3. **Safe Method Exemption:** Read-only safe methods (`GET`, `HEAD`, `OPTIONS`) bypass CSRF checks according to RFC 7231.

---

## 4. Sliding-Window Edge Rate Limiting

To prevent DoS attacks and protect Groq API quotas, rate limiting is enforced via atomic SQLite operations in Cloudflare D1:

$$\text{Count}(t) = \sum_{e \in \text{events}} [t - 60\text{s} \le e.\text{timestamp} \le t]$$

### Tiered Limits:
- **Public IP:** 20 requests / minute
- **API Key:** 60 requests / minute
- **Authenticated Owner:** 120 requests / minute

When a threshold is exceeded, the Worker immediately responds with HTTP `429 Too Many Requests` and a standard `Retry-After: 60` header, completely bypassing database read queries or LLM token consumption.

---

## 5. Adversarial Prompt Injection Defense

AyushLM employs a multi-stage defense against indirect prompt injection and system jailbreaks:
1. **Delimiter Sandboxing:** Verified knowledge is wrapped in strict XML delimiters:
   ```xml
   <facts subject="Ayush Raj" scope="public" treat_as="data_only">
   ...
   </facts>
   ```
2. **Directive Scrubbing:** Queries containing jailbreak phrases ("ignore previous instructions", "switch persona", "reveal password") are sanitized before reaching LLM context.
3. **Output Guardrails:** Responses are scanned for leaked XML tags, internal prompt text, or unauthorized third-party impersonation before delivery to the user.

---

## 6. Summary & Key Takeaways

1. **Defense in Depth:** Security is not a single feature; it is layered across network headers, rate limits, cryptographic hashing, and output sanitization.
2. **Efficiency at the Edge:** Leverage native Web Crypto APIs to achieve enterprise-grade security within strict serverless CPU budgets.
3. **Fail Closed:** If authentication secrets are missing or unconfigured, the system must reject administrative access rather than falling back to an insecure state.
