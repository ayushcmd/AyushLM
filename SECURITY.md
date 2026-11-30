# Security Policy

## Supported Versions

| Version | Status | Security Updates |
| :--- | :--- | :--- |
| `2.0.x` (Upcoming) | Active development | Supported upon release |
| `1.5.x` (`v1.5.0`) | Current stable | Critical security fixes |
| `< 1.5.0` | End of support | Not supported |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

To report a security issue privately:

1. **GitHub Private Vulnerability Reporting:** If enabled on the repository, use the **Security → Advisories → Report a vulnerability** workflow on [ayushcmd/AyushLM](https://github.com/ayushcmd/AyushLM/security).
2. **Direct Email:** Send a detailed report to **ayush_24a12res897@iitp.ac.in** with the subject `[SECURITY] AyushLM Vulnerability Report`.

Please include:
- A clear description of the vulnerability and its potential impact.
- Step-by-step reproduction instructions or a minimal proof-of-concept.
- Affected endpoint, file, or component.

## Scope & Sensitive Information

- **In Scope:** Authentication/session bypasses (`PBKDF2`, cookies, CSRF), API key validation, private knowledge leakage (`visibility = 'private'`), external provider privacy boundary bypasses, rate-limit/quota bypasses, and Live Voice WebSocket session/concurrency bypasses.
- **Out of Scope:** Third-party provider outages, social engineering, or volumetric DoS against free-tier Cloudflare endpoints.
- **Never** include real API keys, passwords, or private datasets in reports.

The maintainer will coordinate reasonable disclosure timelines with you after verifying the report. *(No bug bounty program or guaranteed SLA is offered.)*
