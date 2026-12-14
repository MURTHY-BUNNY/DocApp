# DocCare Doctor Registration and MongoDB Repair Handover

## Problem identified

Development mode could retain the database name embedded in `MONGO_URI` when `MONGO_DATABASE` was not configured. This allowed the live backend to connect to `test` even though the prior configuration logic lacked a mandatory fixed development database. The live database check confirmed that no Doctor User, PendingStaffSignup, or completed/signup OTP challenge existed in the development `test` database.

The two profiles found in `doccare_test` had no matching Doctor Users and were test residues; they must not be migrated or copied.

## Root cause

Database selection was inconsistent: development depended on `MONGO_DATABASE`, while the mandatory intended development database is `test`. Existing test code also used `doccare` as a development fallback. The Doctor OTP and persistence flow itself already creates a pending signup and OTP challenge, and creates the Doctor User and linked DoctorProfile only after successful OTP verification.

## Files changed

- `backend/config/db.js`
- `backend/tests/dbConfiguration.test.js`
- `reports/DocCare_Doctor_Registration_Live_Defect_Report.md`

## Database configuration before and after

Before:

- Development could retain the URI database name or fall back to `doccare`.
- Test mode could select `doccare_test`, but the configuration tests and fallback were inconsistent with the mandatory names.

After:

- Development mode explicitly selects `test`.
- Automated test mode explicitly selects `doccare_test`.
- `MONGO_DATABASE` is accepted only as `test`.
- `MONGO_TEST_DATABASE` is accepted only as `doccare_test`.
- Invalid names are rejected.
- Development and test database names are prevented from being identical.
- The URI database path cannot override the mandatory database selection.

No environment file was opened or modified.

## Doctor persistence repair

The existing staff OTP implementation was verified to preserve the required behavior:

- Signup creates `PendingStaffSignup` and `PatientOtpChallenge` without creating a permanent User.
- Successful OTP verification creates the pending Doctor User.
- DoctorProfile is created or synchronized with the new User ID.
- Duplicate profiles are prevented by the unique `userId` index.
- Profile creation failure returns an error and removes only the User newly created by that verification.
- Existing Doctor records and unique indexes are preserved.

No database migration, record deletion, seed, fake Doctor, or OTP bypass was performed.

## Automated test results

Database configuration:

- Total: 5
- Passed: 5
- Failed: 0
- Skipped: 0

Staff OTP and Doctor persistence integration:

- Total: 24
- Passed: 24
- Failed: 0
- Skipped: 0

The relevant staff OTP integration suite confirmed Doctor User and DoctorProfile creation after successful OTP verification and a matching `DoctorProfile.userId`.

## Live verification status

Read-only live development verification confirmed:

- Mongoose connected to `test`.
- The live Doctor User count in `test` was zero.
- No live Doctor pending signup or signup OTP challenge was inferred or created.
- The backend health endpoint reported the database as connected.

Genuine live registration and OTP verification were not performed because they require an authorized human and OTP delivery. Live Doctor visibility in MongoDB and the authenticated Admin API is therefore NOT VERIFIED.

The test-only `doccare_test` database was not used as live development state.

## Security and data preservation

- No `.env` or credential file was accessed or modified.
- No database records were migrated, copied, deleted, seeded, or reset.
- No credentials, secrets, OTP values, hashes, cookies, or personal values were included.

## Git

- Branch: `feature/doccare-mongodb-doctor-persistence-fix`
- Remote: `https://github.com/MURTHY-BUNNY/DocApp.git`
- Commit hash: pending
- Pushed branch URL: pending

## Remaining blockers

- Genuine human-performed live Doctor registration and OTP verification are required for live persistence verification.
- Authenticated Admin approval and pending-list verification require the existing live Admin session.
- Final commit and push status will be recorded after Git inspection and repository authentication checks.
