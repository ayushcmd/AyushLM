# V2 Phase 1 provider approval proposal

**Final scope update 2026-11-30** — The owner approved Phase 1 completion with Groq and Gemini. OpenRouter activation is deferred outside acceptance, with its disabled adapter retained. Optional collaboration remains disabled by default. This proposal is historical; PR #21 can proceed to owner merge review after final checks.

**Decision update 2026-11-30** — Owner approved Gemini 3.1 Flash-Lite and OpenRouter strict Option A. The owner confirmed the Gemini Free tier and actual limits. Gemini passed generation/streaming and is enabled locally for general-only fallback. OpenRouter remains disabled after unsuccessful strict-policy shortlist probes. The decisions requested below are historical and resolved. Current evidence, quota margins and remaining endpoint limitation are in [the acceptance report](v2-phase1-acceptance-report.md).

Historical proposal prepared 2026-11-30 following the owner's request. Existing .dev.vars values are intact.

## Gemini

Configured gemini-3.8-flash is discoverable and has published free input/output pricing. The compatibility endpoint timed out and the native endpoint returned HTTP 503 high demand. Project quota ceilings and billing-tier status remain unverified.

Proposed free alternative gemini-3.1-flash-lite returned HTTP 200 for discovery and one native synthetic generation. It answered 42 in 2,498 ms using 8 tokens. Standard input/output pricing is free. Compatibility streaming and collaboration quality remain unverified. Approval would permit changing the model allowlist and selected model, followed by quota confirmation and integration evaluation. Personal knowledge sharing would remain disabled.

The earlier gemini-2.5-flash candidate returned HTTP 404 for this account. Published retirement/automatic-routing notices make it unsuitable.

## OpenRouter

The selected nvidia/nemotron-3-ultra-550b-a55b:free endpoint has zero prompt/completion pricing. Discovery lists only Nvidia, tagged nvidia. The generation request with data_collection=deny returned HTTP 404. No request with relaxed privacy restrictions was made.

Option A retains the existing no-data-collection filter and leaves OpenRouter disabled until an eligible endpoint becomes available.

Option B requires separate explicit approval of Nvidia as the downstream host and its current data-handling terms for non-sensitive general conversation. A subsequent patch could then permit the relevant policy for that host only, retain exact model and zero-price restrictions, and rerun generation/streaming tests. Approval would not extend to other hosts, personal knowledge, private data, restricted drafts or openrouter/free.

The documented basic free allowance is 20 RPM/50 RPD. The key reports is_free_tier=true. Configured 15 RPM/45 RPD ceilings remain below those limits with the existing 10% headroom. Other applications sharing this account may exhaust its allowance.

## Requested decisions

1. Approve gemini-3.1-flash-lite, or retain gemini-3.8-flash and wait for capacity.
2. Retain OpenRouter Option A or authorize preparation of the narrow Option B policy patch after reviewing Nvidia's terms.
3. Confirm Gemini project billing tier and quotas before activation.

Primary references checked on 2026-11-30 are [Gemini pricing](https://aistudio.google.com/docs/pricing), [OpenRouter free allowances](https://openrouter.ai/collections/free-models), and [downstream data policies](https://openrouter.ai/docs/guides/privacy/provider-logging). Synthetic evidence is stored in evaluation/v2-*.json.
