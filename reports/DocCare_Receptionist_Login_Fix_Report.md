# DocCare Receptionist Login Authentication Fix

## Root cause

The backend correctly returned an OTP challenge for approved Doctor and Receptionist password login, but the React login flow treated every non-patient login as an immediately authenticated session. The frontend called `redirectAuthenticatedUser()` on an `authenticated: false, requiresOtp: true` response and displayed `Your credentials could not be verified. Please try again.` instead of opening the staff OTP verification flow.

Pending staff could also reach the OTP/password session flow even though the account had not been approved.

## Files modified

- `backend/services/authenticationService.js`
- `backend/services/staffOtpService.js`
- `backend/tests/authentication.integration.test.js`
- `backend/tests/staffOtp.integration.test.js`
- `src/pages/Auth.jsx`
- `src/services/auth.js`
- `reports/DocCare_Receptionist_Login_Fix_Report.md`

## Implemented changes

- Added an explicit staff login approval gate:
  - Suspended accounts are rejected.
  - Rejected accounts are rejected.
  - Pending accounts receive `ACCOUNT_PENDING_APPROVAL` and cannot obtain an OTP challenge.
- Added the same pending approval check during staff OTP verification to prevent an approval-status race.
- Added frontend staff-login OTP functions:
  - Staff login OTP verification.
  - Staff login OTP resend.
- Updated the React login flow to initialize MSG91 or development-test OTP verification for Doctor and Receptionist accounts.
- Preserved the existing Patient login flow.
- Preserved JWT role claims and role authorization; Receptionist JWTs remain role `receptionist` and cannot access Admin-only routes.

## Test results

- Authentication integration suite: 22 passed, 0 failed.
- Staff OTP integration suite: 24 passed, 0 failed.
- Frontend production build: passed.
- OpenAPI validation: passed.
- `git diff --check`: passed.

Covered scenarios:

- Approved active Receptionist valid login.
- Approved active Receptionist incorrect password.
- Pending Receptionist blocked.
- Suspended Receptionist blocked.
- Doctor login preserved.
- Patient login preserved.
- Admin login preserved.
- Receptionist denied access to an Admin-only endpoint.

## Data safety

No existing User, profile, appointment, medical record, prescription, notification, or Admin record was modified or deleted. No `.env` file was read or modified. No migration or seed operation was performed.
