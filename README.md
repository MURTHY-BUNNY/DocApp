# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
# DocCare

DocCare is a React + Vite frontend with an Express/Mongoose backend. The Vite development and preview servers proxy `/api` to the backend at `http://127.0.0.1:5000`.

## Authentication and API client

The frontend uses the shared Axios client in `src/services/apiClient.js`. Requests use same-origin `/api` paths and `withCredentials: true`; authentication is held in an HTTP-only backend cookie. The browser does not persist passwords, JWTs, or MSG91 private credentials.

Patient authentication requires password verification followed by OTP verification. The configured MSG91 SecureOTPWidgetX5UM flow uses a four-digit OTP; the browser passes the code to the widget, while the backend receives and verifies MSG91's opaque access token, compares the verified mobile number with the account, and only then issues the DocCare session. A development-only test OTP mode can be enabled for one designated test patient; it requires `NODE_ENV=development`, `DEV_TEST_OTP_ENABLED=true`, and `DEV_TEST_PATIENT_EMAIL` in the backend environment. The test mode is unavailable in production, and its code is never returned by the API. Doctor and receptionist sign-in remain subject to backend approval. React route guards improve navigation but do not replace backend authorization.

### Discovered Express endpoints

| Method and path | Purpose | Frontend integration |
| --- | --- | --- |
| `GET /` | Readable backend status page | Open `http://localhost:5000/` |
| `GET /api` | API information and route groups | Open `http://localhost:5000/api` |
| `GET /api/health` | Health and database connectivity | Open `http://localhost:5000/api/health` |
| `POST /api/auth/signup` | Register patient, doctor, or receptionist | `registerAccount` in `src/services/auth.js` |
| `POST /api/auth/signin` (`/login` alias) | Validate role credentials; patient flow starts an OTP challenge | `signIn` in `src/services/auth.js` |
| `POST /api/auth/verify-otp` | Verify MSG91 access token and issue patient session | `verifyOtp` in `src/services/auth.js` |
| `POST /api/auth/resend-otp` | Enforce OTP challenge resend restrictions | `resendOtp` in `src/services/auth.js` |
| `GET /api/auth/session` | Validate the cookie and return current user identity | `getSession` in `src/services/auth.js` |
| `POST /api/auth/signout` | Clear the authentication cookie (`204 No Content`) | `signOut` in `src/services/auth.js` |
| `GET /api/doctors` | Public approved-doctor directory with pagination, name, location, specialization, experience, and fee filters | `listDoctors` in `src/services/doctorService.js` |
| `GET /api/doctors/:id` | Public profile for an active, approved doctor | `getDoctorProfile` in `src/services/doctorService.js` |
| `POST /api/doctors/profile` | Create or upsert the authenticated approved doctor’s profile | Backend API; doctor JWT and `doctor` role required |
| `GET /api/doctors/me` | Read the authenticated approved doctor’s profile | Backend API; doctor JWT and `doctor` role required |
| `PUT /api/doctors/me` | Update permitted fields on the authenticated approved doctor’s profile | Backend API; doctor JWT and `doctor` role required |

Doctor profiles use a separate `DoctorProfile` document with a unique `userId`, consultation fee, about text, optional profile image, languages, clinic address, consultation type, and availability. Name, specialization, qualifications, and experience are read from the linked `User` account rather than duplicated. Directory filters accept `search`, `specialization`, `location`, `minExperience`, `maxExperience`, `minFee`, and `maxFee`, with `page`, `limit`, and `sortBy` controls. Fee values have no assumed currency.

Appointment, patient-management, medical-record, prescription, notification, and support APIs are implemented. Approved staff can manage operational appointments and clinical records; pending staff remain profile-only. No admin role or admin approval API is included.

The doctor directory and profile pages load approved, active doctor profiles from the backend. Ratings are not shown because no ratings API exists. Fees, clinic addresses, and availability are displayed only when provided by a doctor profile; no appointment form submissions are sent or persisted. MSG91 delivery and verification depend on valid server configuration and have not been represented as tested here.

## Frontend route directory

Routes are declared in `src/App.jsx`. The shared navigation and footer wrap the routes. Dashboard sections use the role dashboard URL with a `section` query parameter; they are not separate server/API routes.

### Public pages

| Route | Page | Access / behavior |
| --- | --- | --- |
| `/` | Home | Public landing page with featured approved doctor profiles loaded from the backend. |
| `/about` | About DocCare | Public overview and current capability notes. |
| `/contact` | Contact | Public contact-form preview; the form does not send or store messages. |
| `/doctors` | Find doctors | Public API-backed directory; supports `q`, `location`, and `specialty` query parameters, experience and fee filters, sorting, and pagination. |
| `/doctors/:id` | Doctor profile | Public profile identified by its DoctorProfile MongoDB ID. |

### Authentication pages

| Route | Page | Access / behavior |
| --- | --- | --- |
| `/signup` | Signup | Unified role-selection and registration page. |
| `/signin` | Sign in | Unified role-selection/sign-in; patient access requires MSG91 OTP verification. |
| `/login` | Redirect | Redirects to `/signin`. |

### Patient pages

| Route | Page | Access / behavior |
| --- | --- | --- |
| `/patient/dashboard` | Patient dashboard | Requires an authenticated patient session. Overview, profile, medical records, and notifications are available as dashboard sections; data/edit operations without APIs are identified as unavailable. |
| `/book/:id` | Appointment request preview | Requires an authenticated patient and a valid sample doctor ID. No request is submitted or saved. |
| `/confirmation` | Booking status | Requires an authenticated patient; explicitly reports that no appointment is confirmed. |
| `/appointments` | My appointments | Requires an authenticated patient; status tabs are UI-only until appointment APIs exist. |

### Doctor and receptionist pages

| Route | Page | Access / behavior |
| --- | --- | --- |
| `/doctor/dashboard` | Doctor dashboard | Requires an approved doctor session. Overview, appointments, patient list, schedule, and profile sections. |
| `/receptionist/dashboard` | Receptionist dashboard | Requires an approved receptionist session. Overview, patient registration/management, appointments, directory, and profile sections. |

No admin role, admin authorization, admin page, or admin route exists. No admin login or approval bypass is provided.

Any unmatched path renders the 404 page. `ErrorBoundary` provides a recoverable fallback for rendering errors.

### Local browser URLs

- Frontend home: `http://localhost:5173/`
- About: `http://localhost:5173/about`
- Contact: `http://localhost:5173/contact`
- Doctor directory: `http://localhost:5173/doctors`
- Doctor profile preview: `http://localhost:5173/doctors/1`
- Signup: `http://localhost:5173/signup`
- Sign in: `http://localhost:5173/signin`
- Login alias: `http://localhost:5173/login`
- Patient dashboard: `http://localhost:5173/patient/dashboard`
- Patient booking preview: `http://localhost:5173/book/1` (patient session required)
- Patient booking status: `http://localhost:5173/confirmation` (patient session required)
- Patient appointments: `http://localhost:5173/appointments` (patient session required)
- Doctor dashboard: `http://localhost:5173/doctor/dashboard` (approved doctor session required)
- Receptionist dashboard: `http://localhost:5173/receptionist/dashboard` (approved receptionist session required)

Backend browser URLs:

- `http://localhost:5000/`
- `http://localhost:5000/api`
- `http://localhost:5000/api/health`

## Development

Run the backend from `backend/` with `npm run dev`, and run the frontend from the repository root with `npm run dev`.
