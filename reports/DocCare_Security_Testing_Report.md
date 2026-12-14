# DocCare Security Testing Report

**Date:** 14 December 2026 · **Assessment type:** controlled automated checks plus static configuration review · **Overall:** PASS WITH LIMITATIONS.

## Verified controls

| Control | Evidence | Result |
|---|---|---|
| CORS origin allow/deny and preflight | 3 passing cases in `server.test.js` | PASS |
| Protected API fail-closed while DB is unavailable | Passing server test | PASS |
| Malformed JSON handled centrally | Passing server test | PASS |
| Mongo connection diagnostics redact URI/credentials | Passing diagnostic tests; no secret output captured | PASS |
| MSG91 token success/error mapping | 2 `msg91Service.test.js` cases with mocked HTTP | PASS (unit only) |
| JWT, role and OTP abuse cases | Existing tests cover valid/invalid/expired tokens, role mismatch, replay, limits and cooldown | BLOCKED at DB suite setup |

Static inspection also found Helmet enabled by default, credentialed CORS limited to configured client origin, JSON/form body limits, and route middleware that combines authentication, role authorization and staff approval checks. These are configuration observations, not proof of every endpoint's enforcement.

## Not verified dynamically

- IDOR across real patient records, clinical record access, and doctor ownership.
- Approved/pending/rejected/suspended staff access behavior.
- Live cookie Secure/SameSite behavior over HTTPS and browser CSRF exposure.
- Live JWT revocation/session invalidation paths.
- XSS rendering behavior, injection resistance across all inputs, rate-limit behavior under requests, browser console leakage.
- Real MSG91 tokens or any real OTP send. Provider tests use mocked responses.
- Penetration testing or broad automated scanning.

## Findings

No exploitable application vulnerability was confirmed by available evidence. The primary security testing blocker is the Atlas DNS timeout, which prevented authorization and ownership integration assertions from reaching the database. Do not interpret blocked checks as passed. Re-run those tests in staging using synthetic records, and verify cookie attributes and browser rendering with HTTPS before production approval.

## Issue references

- QA-001: DB integration blocked by Atlas DNS.
- QA-002: Browser/component automation absent.
- QA-004: Five lint warnings; two are React hook warnings in app code.

No functional/security code was changed during this QA pass because no runtime security defect was confirmed.
