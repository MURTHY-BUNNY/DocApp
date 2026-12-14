# DocCare Manual Test Checklist

**Status:** Prepared, not executed. Use synthetic accounts and a staging database. Do not use real patient data or real OTP sends without an approved, cost-controlled test account.

## Environment and startup

- [ ] Start backend with a dedicated test/staging DB; verify readiness and `/api/health` reports DB state accurately.
- [ ] Verify startup failure for unavailable DB is clear and contains no URI or credential.
- [ ] Start Vite; verify `/api` proxy, Swagger UI and OpenAPI JSON load.
- [ ] Verify graceful backend shutdown and reconnection behavior.

## Patient registration and booking

- [ ] Register synthetic patient; verify 202 challenge is shown as pending, not complete.
- [ ] Verify valid provider OTP, invalid/expired OTP, resend cooldown, attempt limit, replay rejection, and mobile binding.
- [ ] Sign in/out; refresh session; verify cookies and ownership boundaries.
- [ ] Search approved doctors with empty results, filters, pagination and API failure; distinguish failure from empty state.
- [ ] View doctor profile and book an available future slot.
- [ ] Attempt out-of-availability, past, duplicate and same-slot concurrent bookings; verify one winner and controlled conflict.
- [ ] Verify appointment history, cancellation and status transitions.

## Staff and clinical workflow

- [ ] Register Doctor and Receptionist with controlled OTP; verify no account before OTP and pending approval after verification.
- [ ] Verify pending, rejected, suspended and approved login behavior separately.
- [ ] Admin approves staff; staff signs in and manages permitted profile/schedule data.
- [ ] Receptionist searches/registers synthetic patient and books; verify clinical notes/prescriptions remain inaccessible.
- [ ] Doctor accesses only owned appointments; creates record and prescription against valid workflow.
- [ ] Patient reads only own records/prescriptions; another patient and unrelated doctor are denied.

## Admin and authorization

- [ ] Provision admin through supported script in isolated environment; verify no public admin signup.
- [ ] Test admin login, invalid credentials, session, logout, password change and revocation.
- [ ] Approve/reject/suspend/reactivate staff; verify persisted state, reason validation, audit entries and session invalidation.
- [ ] Test patient, doctor, receptionist, admin and unauthenticated access against each protected module.
- [ ] Change browser route/client role state and confirm backend still denies unauthorized operations.

## Frontend, security and reliability

- [ ] Test pages, navigation, forms, validation, loading/empty/error/success states at desktop/mobile widths.
- [ ] Inspect browser console/network for failed assets, duplicate requests, unhandled errors and infinite loading.
- [ ] Verify secure cookie attributes in HTTPS staging; CORS allow/deny; invalid/expired/revoked JWT; rate limits.
- [ ] Submit harmless XSS/injection strings; verify validation/encoding and no sensitive error leakage.
- [ ] Observe app after temporary DB disconnection/recovery; confirm errors recover without duplicate writes.
- [ ] Record timings for health, directory, login, dashboard and appointment queries under controlled staging data.

Record date, build commit, browser/version, role, test data IDs (never credentials/OTP), observed status and evidence for each checked item.
