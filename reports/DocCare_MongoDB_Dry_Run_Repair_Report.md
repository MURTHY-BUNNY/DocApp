# DocCare MongoDB Dry-Run Repair Report

## Scope and Safety

This report is a read-only consistency assessment. It performs no inserts, updates, deletes, migrations, collection drops, or database resets. No repair has been applied.

## Current Runtime

- Runtime environment: `development`
- Runtime database name: `test`
- Read-only test database checked: `doccare_test`
- Current user count: 1
- Current doctor count: 0
- Current DoctorProfile count: 0

## Database Separation Findings

The runtime URI currently selects the `test` database. Test mode separately rewrites the URI to `doccare_test`. This explains why live and integration-test records can appear in different databases.

Switching development to an explicit new database requires a separately approved migration plan. Existing records in `test` must not be assumed transferable or deleted.

## Orphan Assessment

| Collection | Missing relationship | Distinct missing references | Original user in `doccare_test` | Safe repair |
|---|---|---:|---:|---|
| `appointments` | `patientId` -> `users._id` | 1 | 0 matches | No - no original user identified |
| `appointments` | `doctorId` -> `users._id` | 1 | 0 matches | No - no original user identified |
| `medicalrecords` | `patientId` -> `users._id` | 1 | 0 matches | No - no original user identified |
| `medicalrecords` | `doctorId` -> `users._id` | 1 | 0 matches | No - no original user identified |
| `prescriptions` | `patientId` -> `users._id` | 1 | 0 matches | No - no original user identified |
| `prescriptions` | `doctorId` -> `users._id` | 1 | 0 matches | No - no original user identified |
| `notifications` | `userId` -> `users._id` | 30 | 0 matches | No - no original user identified |

## Appointment Relationship Findings

- 2 appointments exist.
- One distinct patient reference is missing.
- One distinct doctor reference is missing.
- Appointment documents contain no confirmed evidence that the missing users can be restored safely.

## Clinical Relationship Findings

- 1 medical record has missing patient and doctor references.
- 1 prescription has missing patient and doctor references.
- Appointment references for these records resolve to existing appointment documents.
- The missing user identities cannot be reconstructed without external source data.

## Notification Findings

- 37 notifications exist.
- 30 distinct `userId` values do not match any user in the runtime database.
- No matching original users were found in `doccare_test`.
- Notifications require manual review before reassignment or archival.

## Cross-Database Search Limitation

Atlas credentials used for this audit were not authorized to list all databases in `admin`. The report therefore checked the runtime database and the known test database only. Additional databases cannot be ruled out without credentials that provide read access and a separately approved search scope.

## Repair Decision

No orphan repair is approved or recommended at this stage.

Manual review is required to determine whether each missing reference belongs to:

- a deleted user,
- a user imported into another database,
- a test fixture,
- or an unintended write.

Do not create fake patient or doctor users and do not guess object IDs.
