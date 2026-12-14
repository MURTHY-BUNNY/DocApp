# DocCare Doctor MongoDB Persistence Repair Report

## Summary

The complete Doctor registration, OTP verification, MongoDB, Admin API, and public directory flow was inspected. The registration flow now persists a linked `DoctorProfile` immediately after a Doctor `User` is created, and Admin approval synchronizes legacy or missing profiles.

No live records were created, modified, deleted, migrated, or reseeded.

## Root Cause

The live development database had no Doctor records at audit time. The Admin API itself queries the `users` collection with `role: "doctor"`, so it cannot display Doctors that were never persisted.

A separate persistence defect was that successful staff OTP verification created the Doctor `User` but did not create a corresponding `DoctorProfile`. The public directory and profile endpoints also lacked a publication guard for profiles that had not been assigned a consultation fee.

## Database Selection Findings

- Development runtime database: `test`
- Automated test database: `doccare_test`
- Test mode was already separated from development mode.
- No `.env` file was modified.
- No database was switched automatically.
- Development database switching remains a manual migration decision.

The backend now safely logs the connected database name. MongoDB URIs and credentials are not logged.

## MongoDB Persistence Findings

Live read-only counts:

- Users: 1
- Doctor accounts: 0
- Pending Doctors: 0
- Approved Doctors: 0
- Rejected Doctors: 0
- DoctorProfile documents: 0
- Doctors missing profiles: 0
- Profiles missing Doctor users: 0
- Admin audit logs: 5

Isolated test database read-only counts after testing:

- Users: 0
- Doctors: 0
- DoctorProfile documents: 1

The remaining test-database profile is a test-artifact reference requiring manual review. It was not deleted or migrated.

## Files Inspected

- `backend/config/db.js`
- `backend/server.js`
- `backend/app.js`
- `backend/models/User.js`
- `backend/models/DoctorProfile.js`
- `backend/services/staffOtpService.js`
- `backend/services/registrationService.js`
- `backend/services/doctorService.js`
- `backend/controllers/authController.js`
- `backend/controllers/adminManagementController.js`
- `backend/routes/adminRoutes.js`
- `backend/routes/doctorRoutes.js`
- `backend/middleware/authenticateToken.js`
- `backend/middleware/authorizeRoles.js`
- `backend/middleware/signupValidation.js`
- `backend/utils/registrationCatalog.js`
- `src/pages/Auth.jsx`
- `src/pages/AdminDashboard.jsx`
- `src/services/auth.js`
- `src/services/admin.js`
- `src/services/apiClient.js`

## Files Modified

- `backend/models/DoctorProfile.js`
- `backend/services/staffOtpService.js`
- `backend/services/doctorService.js`
- `backend/controllers/adminManagementController.js`
- `backend/tests/registration.integration.test.js`
- `backend/tests/staffOtp.integration.test.js`
- `backend/tests/authentication.integration.test.js`

## Code Changes

### Doctor Profile Registration

Successful doctor OTP verification now:

1. Creates or recovers the exact Doctor `User`.
2. Creates or updates the corresponding `DoctorProfile` using `userId: user._id`.
3. Uses the unique `userId` index to prevent duplicate profiles.
4. Records safe structured diagnostics containing the database name and saved IDs.
5. Consumes the OTP challenge only after account/profile persistence succeeds.

If a profile write fails after a new User is created, the new Doctor User is removed as a rollback for this verification only. Existing users are not deleted.

### Profile Model

`consultationFee` is no longer required for the pending registration profile. A profile can exist while awaiting an approved Doctor to publish profile and fee details. Public directory queries now require a non-negative consultation fee.

### Approval Synchronization

Doctor approval now calls `findOneAndUpdate()` with `upsert: true` and `userId` set to the approved User. Legacy approved Doctors can therefore receive a profile record without duplicating an existing one.

### Public Directory

Both directory and public profile queries require:

- Doctor role
- Approved status
- Active or missing account status
- Existing profile
- Consultation fee present and non-negative

### Diagnostics

Registration diagnostics log:

- Database name
- Saved Doctor User ID
- Saved DoctorProfile ID

They do not log passwords, hashes, OTP values, JWTs, URIs, or credentials.

## Automated Tests

Executed:

```text
node --test --test-concurrency=1
tests/dbConfiguration.test.js
tests/registration.integration.test.js
tests/staffOtp.integration.test.js
tests/authentication.integration.test.js
tests/doctorManagement.integration.test.js
```

Exact result:

- Total: 78
- Passed: 78
- Failed: 0

Coverage includes:

- Development/test database separation
- Doctor registration
- Doctor OTP verification
- Doctor User creation
- Linked DoctorProfile creation
- Duplicate registration
- Duplicate profile prevention
- Doctor profile updates
- Missing and invalid profile fields
- Pending Admin Doctor listing
- Approved Admin Doctor listing
- Doctor approval
- Admin authorization
- Public directory filtering
- Appointment and clinical ownership

## Frontend Build

```text
npm run build
```

Result:

- Vite production build passed
- 2314 modules transformed
- HTML/CSS/JavaScript bundles generated

The existing Admin API service already sends real `/api/admin/doctors` requests. Search, approval-status filters, pagination, refresh, loading, and API errors were verified as connected to backend responses.

## Live Verification

Live verification was not performed by registering or approving a real Doctor. The live database was read-only and contains 0 Doctor accounts and 0 DoctorProfile documents.

Therefore, live MongoDB and live Admin Portal behavior cannot be claimed as successful.

## Manual Verification Procedure

Use the development environment only after confirming it uses the intended database:

1. Start the backend and confirm the startup log contains the intended database name.
2. Register a Doctor through the React signup page.
3. Complete OTP verification.
4. Confirm the API returns `201`, role `doctor`, and `approvalStatus: pending`.
5. Read `users` and confirm the new Doctor `role: "doctor"`, active account status, and pending approval.
6. Read `doctorprofiles` and confirm `userId` equals the saved User `_id`.
7. Log in to the Admin Portal.
8. Open Doctors and select Pending.
9. Confirm the Doctor appears.
10. Approve the Doctor.
11. Confirm MongoDB updates `approvalStatus` to `approved`.
12. Open Approved in the Admin Doctor list.
13. Have the Doctor set consultation fee and profile details.
14. Confirm the public Doctor directory shows the profile only after publication requirements are met.

## Remaining Defects and Risks

- The live database remains `test`; switching to a separately named development database requires explicit approval and migration planning.
- No live Doctor account or profile exists yet.
- Test database `doccare_test` contains one DoctorProfile without a matching User; it requires manual review and is not an application live-data issue unless intentionally reused.
- SMS MSG91 verification was not live-tested. The development OTP tests are mocked/test-mode evidence, not real SMS delivery evidence.
- Orphan cleanup was not performed.
- The profile write and User write are not in a MongoDB transaction. A profile failure rollback protects newly created Doctors, but deployments requiring a full atomic guarantee should use a replica-set transaction.
