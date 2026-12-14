# DocCare API Testing Report

**Date:** 14 December 2026 · **Environment:** local workspace · **Status:** partial; database dependent coverage blocked.

## Configuration and evidence

- Axios frontend base URL: `/api` (static inspection).
- Vite dev and preview proxy: `/api` → `http://127.0.0.1:5000` (static inspection).
- OpenAPI: 3.0.3; 70 paths, 22 tags, 16 schemas; `node scripts/validateSpec.js` passed structural checks.
- Runtime API evidence came from 12 `server.test.js` tests with Mongo disconnected. DB-backed API tests did not initialize because Atlas SRV DNS returned `querySrv ETIMEOUT`.
- Swagger examples were not counted as runtime responses. No live API server was started against Atlas in this run.

## Executed API matrix

| Endpoint / method | Role | Scenario | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|
| `GET /api/health` | Public | DB disconnected | 503 + disconnected status | 503 + disconnected | PASS | `backend/tests/server.test.js` |
| `GET /` | Public | Root endpoint | 200 HTML | 200 HTML | PASS | `backend/tests/server.test.js` |
| `GET /api` | Public | API information | 200 JSON route index | 200 JSON | PASS | `backend/tests/server.test.js` |
| `POST /api/auth/signout` | Any | Signout when DB down | Clear session cookie | Cleared | PASS | `backend/tests/server.test.js` |
| `OPTIONS` API preflight | Browser | Configured client origin | CORS credentials/preflight headers | Allowed | PASS | `backend/tests/server.test.js` |
| API CORS request | Browser | Unconfigured origin | No allow-origin header | Denied | PASS | `backend/tests/server.test.js` |
| `GET /api/<protected>` | Unauthenticated | DB down | Fail closed with 503 | 503 | PASS | `backend/tests/server.test.js` |
| `GET /unknown` | Public | Unknown route | JSON 404 | JSON 404 | PASS | `backend/tests/server.test.js` |
| API JSON request | Public | Malformed JSON | Controlled error response | Controlled | PASS | `backend/tests/server.test.js` |
| `POST /api/auth/signup`, OTP routes | Patient/Doctor/Receptionist | Signup, verify, resend, replay | Challenge rules and status contracts | Not reached | BLOCKED | DB integration setup timeout |
| `GET/POST /api/doctors`, `/api/appointments` | Patient/Doctor/Receptionist | Directory, schedule, booking, ownership | Route-specific status/schema | Not reached | BLOCKED | DB integration setup timeout |
| `/api/medical-records`, `/api/prescriptions` | Patient/Doctor | CRUD and ownership rules | Route-specific status/schema | Not reached | BLOCKED | DB integration setup timeout |
| `/api/admin/*` | Admin | Login, dashboard, account actions | Route-specific status/schema | Not reached | BLOCKED | DB integration setup timeout |

The matrix represents executed runtime cases and important blocked route groups. It does not claim every documented operation was called. The complete existing operation inventory is exposed through the validated OpenAPI document.

## Test suite inventory

Existing integration/API tests cover authentication, patient/staff registration, staff OTP, dashboards, doctor management and availability, clinical records/prescriptions, disconnected server behavior, and the MSG91 service adapter. The full `node --test` run reports 108 results: 14 passed, 94 failed at runner level due shared environment setup failure. The 94 are classified blocked: 92 DB-dependent named cases and two suite lifecycle failures. No DB-backed assertion outcome is available.

## Limitations / next execution

Run `cd backend; npm test` on an approved network with DNS connectivity to the configured Atlas cluster and a dedicated `doccare_test` DB. Then execute route-level authentication/role cases using generated synthetic data. No production collection reset or external OTP sends should be used. Save HTTP status, response schema, role, scenario and evidence from actual responses in the register.
