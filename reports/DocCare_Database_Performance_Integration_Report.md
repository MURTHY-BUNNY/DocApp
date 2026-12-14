# DocCare Database, Integration and Performance Report

**Date:** 14 December 2026 · **Status:** database integration blocked; performance evidence limited.

## Database and reliability

The inspected Mongoose connection code forces TLS, bounds server selection/connect time, validates the connection string format without logging it, applies `NODE_ENV=test` database-name rewriting to `doccare_test`, initializes model indexes after connect, and exposes actual connection readiness in health checks. Error formatting handles DNS, socket, authentication and URI parse categories while redacting credentials. These observations are static code review.

Live Atlas access did not work: SRV DNS lookup timed out (`querySrv ETIMEOUT`). Therefore, database CRUD, relations, unique constraints, TTL expiration, index correctness, data cleanup, query plans, failure recovery and consistency were not dynamically tested. Integration tests did not reach their database-dependent assertions. No test writes or cleanup operations were performed because the database never connected.

## Integration journeys

| Journey | Existing coverage | Execution status |
|---|---|---|
| Doctor signup → OTP → approval → profile/schedule | Staff OTP, registration, doctor management suites | BLOCKED |
| Receptionist signup → approval → dashboard/patient lookup | Staff OTP and dashboard suites | BLOCKED |
| Patient signup → login → directory → booking | Registration, auth, doctor management suites | BLOCKED |
| Appointment → record/prescription → patient read | Clinical records suite | BLOCKED |
| Admin login → approval/account management/audit | Auth/admin implementation and suites | BLOCKED |
| Unauthorized/ownership checks | Auth, dashboard, clinical suites | BLOCKED |

No browser was available and Playwright/Puppeteer were absent, so end-to-end UI journeys were not attempted. MSG91 provider unit tests passed against mocked responses only.

## Performance and reliability

| Measure | Actual evidence |
|---|---|
| Frontend production build | 1.75 seconds, Vite 8.4.1 |
| JS output | 477.27 kB (141.29 kB gzip) |
| CSS output | 49.56 kB (9.90 kB gzip) |
| Health/API response latency | Not measured as a timing benchmark |
| Doctor directory/login/dashboard/appointment latency | Not measured |
| DB query plan, pagination efficiency, indexes | Not measured dynamically |
| Load, memory leak, reconnect behavior | Not tested |

Build timing is a single local observation, not a performance target or repeatable benchmark. No high-volume or production load was generated.

## Safe next run

Use a staging MongoDB database dedicated to DocCare QA and network access approved for that environment. Confirm DNS/Atlas access without displaying URI values, run the existing Node test suite, record the runner summary, then perform synthetic-data journeys. Avoid real patient data and real OTP sends. Add browser automation only when its dependency/toolchain is available and reviewed.
