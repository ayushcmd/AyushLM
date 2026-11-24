# ADR-007: Single-Owner Authentication and Secure Edge Session Model

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Authentication, Session Management & Owner Access Control

---

## 1. Context & Problem Statement
AyushLM V1.0 is a centralized personal language intelligence platform representing Ayush Raj (`ayushcmd`). Unlike public multi-tenant SaaS applications, AyushLM has exactly one administrative owner and authorized operator: Ayush Raj.

Implementing a standard multi-tenant user authentication framework (e.g., self-registration, public user database tables, email verification flows, password reset emails) would introduce substantial liability:
1. **Unnecessary Attack Surface:** User registration endpoints invite bot signups, credential stuffing, and identity enumeration.
2. **Authorization Bugs:** Multi-tenant systems frequently suffer from Broken Object Level Authorization (BOLA/IDOR) vulnerabilities where tenant boundaries fail.
3. **Operational Overhead:** Managing transactional email infrastructure, email verification tokens, and user password resets violates the zero-cost and minimalist design principles of AyushLM.
4. **Architectural Distraction:** AyushLM requires administrative capabilities for knowledge management, API key rotation, and private queries, which only Ayush Raj should ever possess.

---

## 2. Decision
We establish a **Strict Single-Owner Authentication and Ephemeral Session Architecture**:

1. **No Public User Registration:** There are no user sign-up routes, no public user database tables, and no multi-tenant roles. Public visitors interact anonymously with public read endpoints under rate-limiting.
2. **Environment-Bound Master Credentials:** The owner password is provided via environment secret (`AYUSHLM_OWNER_PASSWORD`). Passwords are never stored in plaintext.
3. **PBKDF2 Password Hashing:** For edge-compatible verification without heavy native binaries, passwords are confirmed using Web Crypto standard PBKDF2 with HMAC-SHA-256 and 100,000 iterations.
4. **Cryptographically Secure Session Tokens:** Successful login generates a 256-bit (32-byte) CSPRNG random token encoded as a 64-character hexadecimal string.
5. **Session Token Hashing at Rest:** The raw session token is returned exclusively to the owner via an HTTP-only cookie or bearer token. The database table `owner_sessions` stores only the SHA-256 hash of the token (`token_hash`), ensuring that a database dump does not expose live session tokens.
6. **Stateless Edge Middleware:** The gateway middleware extracts the cookie or Authorization header, hashes the incoming token with SHA-256, and queries `owner_sessions WHERE token_hash = ? AND expires_at > CURRENT_TIMESTAMP`.
7. **Session Lifecycle:** Sessions have a strict default lifespan of 24 hours (`86,400` seconds). Logging out (`POST /auth/logout`) immediately deletes the session row from D1.

---

## 3. Consequences

### Positive
- **Zero Multi-Tenant Vulnerability:** IDOR, tenant leakage, and unauthorized registration vulnerabilities are structurally eliminated.
- **Minimal Codebase:** The entire owner authentication logic resides in lightweight, self-contained edge modules (~150 lines of code) without heavy identity provider dependencies.
- **Defense in Depth:** Even with read access to the D1 database, an attacker cannot recover plaintext passwords or active session tokens due to PBKDF2 and SHA-256 hashing.
- **Edge Native Compatibility:** Uses the standardized W3C Web Crypto API (`crypto.subtle`), running identically on Cloudflare Workers edge nodes and Node.js.

### Negative / Trade-offs
- **Single Point of Credential Loss:** If the owner secret is lost or compromised, it must be updated directly in the server environment/wrangler secrets.
- **No Self-Service Password Reset:** Requires environment variable management for credential updates.
