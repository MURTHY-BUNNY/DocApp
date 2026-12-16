/**
 * DocCare OpenAPI 3.0 specification.
 *
 * This module exports a fully-resolved spec object (no file-scanning) so it
 * works reliably with the ES-module build.  swagger-jsdoc is used only to
 * merge the definition object into a valid OpenAPI document; no JSDoc comment
 * scanning is performed.
 */

import swaggerJsdoc from 'swagger-jsdoc';

// ─── Reusable component schemas ──────────────────────────────────────────────

const components = {
  securitySchemes: {
    bearerAuth: {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description:
        'JWT access token obtained from `POST /api/auth/login` (users) or `POST /api/admin/auth/login` (admins). ' +
        'Sign in first, then paste the token here, or rely on the `doccare_token` HttpOnly cookie ' +
        'which is set automatically and sent with every same-origin request.',
    },
  },
  schemas: {
    // ── Pagination ──────────────────────────────────────────────────────────
    Pagination: {
      type: 'object',
      properties: {
        page: { type: 'integer', example: 1 },
        limit: { type: 'integer', example: 20 },
        total: { type: 'integer', example: 42 },
        totalPages: { type: 'integer', example: 3 },
      },
    },
    // ── Error responses ──────────────────────────────────────────────────────
    ErrorResponse: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: false },
        message: { type: 'string', example: 'Human-readable error description.' },
        code: { type: 'string', example: 'SOME_ERROR_CODE' },
        errors: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              field: { type: 'string', example: 'email' },
              message: { type: 'string', example: 'Enter a valid email address.' },
            },
          },
        },
      },
    },
    // ── Users / Auth ─────────────────────────────────────────────────────────
    PublicUser: {
      type: 'object',
      properties: {
        id: { type: 'string', example: '664c1f2a3b4e5f6789abcdef' },
        fullName: { type: 'string', example: 'Jane Doe' },
        email: { type: 'string', format: 'email', example: 'jane@example.com' },
        mobile: { type: 'string', example: '+919876543210' },
        role: { type: 'string', enum: ['patient', 'doctor', 'receptionist', 'admin'] },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    SessionUser: {
      allOf: [
        { $ref: '#/components/schemas/PublicUser' },
        {
          type: 'object',
          properties: {
            approvalStatus: {
              type: 'string',
              enum: ['pending', 'approved', 'rejected'],
              description: 'Present for doctor and receptionist roles only.',
            },
          },
        },
      ],
    },
    // ── Doctor ───────────────────────────────────────────────────────────────
    AvailabilitySlot: {
      type: 'object',
      required: ['dayOfWeek', 'startTime', 'endTime'],
      properties: {
        dayOfWeek: {
          type: 'string',
          enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        },
        startTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '09:00' },
        endTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', example: '17:00' },
      },
    },
    DoctorPublicProfile: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'DoctorProfile document _id', example: '664c1f2a3b4e5f6789abcdef' },
        fullName: { type: 'string', example: 'Dr. Murthy Kothagundla' },
        specialization: { type: 'string', example: 'Cardiology' },
        qualifications: { type: 'string', example: 'MBBS, MD' },
        experience: { type: 'integer', example: 12 },
        consultationFee: { type: 'number', example: 500 },
        about: { type: 'string', example: 'Provides evidence-based cardiac care.' },
        profileImage: { type: 'string', nullable: true, example: 'https://example.com/photo.jpg' },
        languages: { type: 'array', items: { type: 'string' }, example: ['English', 'Telugu'] },
        clinicAddress: { type: 'string', example: 'Block A, City Hospital' },
        consultationType: { type: 'string', nullable: true, enum: ['in-person', 'online', 'both', null] },
        availability: { type: 'array', items: { $ref: '#/components/schemas/AvailabilitySlot' } },
      },
    },
    DoctorMyProfile: {
      allOf: [
        { $ref: '#/components/schemas/DoctorPublicProfile' },
        {
          type: 'object',
          properties: {
            email: { type: 'string', format: 'email' },
            mobile: { type: 'string' },
            role: { type: 'string', enum: ['doctor'] },
            registrationNumber: { type: 'string' },
            hospital: { type: 'string' },
            approvalStatus: { type: 'string', enum: ['pending', 'approved', 'rejected'] },
            accountStatus: { type: 'string', enum: ['active', 'suspended'] },
            hasPublicProfile: { type: 'boolean', description: 'False until a DoctorProfile document is created.' },
          },
        },
      ],
    },
    // ── Appointment ───────────────────────────────────────────────────────────
    Appointment: {
      type: 'object',
      properties: {
        _id: { type: 'string', example: '664c1f2a3b4e5f6789abcdef' },
        patientId: { type: 'object', description: 'Populated with fullName, email, mobile' },
        doctorId: { type: 'object', description: 'Populated with fullName, specialization' },
        appointmentDate: { type: 'string', format: 'date-time' },
        startTime: { type: 'string', example: '09:00' },
        endTime: { type: 'string', example: '09:30' },
        type: { type: 'string', enum: ['consultation', 'follow-up', 'emergency'] },
        status: { type: 'string', enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'] },
        reason: { type: 'string', example: 'Routine checkup' },
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' },
      },
    },
    // ── Medical record & prescription ────────────────────────────────────────
    MedicalRecord: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        patientId: { type: 'object' },
        doctorId: { type: 'object' },
        appointmentId: { type: 'string', nullable: true },
        recordType: { type: 'string', example: 'lab-report' },
        title: { type: 'string', example: 'Blood Panel' },
        description: { type: 'string' },
        diagnosis: { type: 'string' },
        treatmentNotes: { type: 'string' },
        isConfidential: { type: 'boolean', default: false },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    Medication: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', example: 'Metformin 500 mg' },
        dosage: { type: 'string', example: '1 tablet twice daily' },
        duration: { type: 'string', example: '30 days' },
        instructions: { type: 'string' },
      },
    },
    Prescription: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        patientId: { type: 'object' },
        doctorId: { type: 'object' },
        medications: { type: 'array', items: { $ref: '#/components/schemas/Medication' } },
        diagnosis: { type: 'string' },
        notes: { type: 'string' },
        isActive: { type: 'boolean' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    // ── Notification ─────────────────────────────────────────────────────────
    Notification: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        userId: { type: 'string' },
        type: { type: 'string', example: 'appointment' },
        title: { type: 'string', example: 'Appointment confirmed' },
        message: { type: 'string' },
        isRead: { type: 'boolean' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    // ── Admin / master data ───────────────────────────────────────────────────
    Specialization: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        name: { type: 'string', example: 'Cardiology' },
        key: { type: 'string', example: 'cardiology' },
        description: { type: 'string' },
        isActive: { type: 'boolean' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    Department: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        name: { type: 'string', example: 'Front Desk' },
        key: { type: 'string', example: 'front-desk' },
        description: { type: 'string' },
        isActive: { type: 'boolean' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    StaffUser: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        fullName: { type: 'string' },
        email: { type: 'string' },
        mobile: { type: 'string' },
        role: { type: 'string' },
        approvalStatus: { type: 'string', enum: ['pending', 'approved', 'rejected'] },
        accountStatus: { type: 'string', enum: ['active', 'suspended'] },
        specialization: { type: 'string' },
        qualifications: { type: 'string' },
        experience: { type: 'integer' },
        registrationNumber: { type: 'string' },
        hospitalName: { type: 'string' },
        employeeId: { type: 'string' },
        department: { type: 'string' },
        shiftTiming: { type: 'string' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
    AuditLog: {
      type: 'object',
      properties: {
        _id: { type: 'string' },
        adminId: { type: 'object', description: 'Populated with fullName, email' },
        action: { type: 'string', example: 'doctor.approve' },
        targetType: { type: 'string', example: 'user' },
        targetId: { type: 'string' },
        changes: { type: 'object' },
        reason: { type: 'string' },
        createdAt: { type: 'string', format: 'date-time' },
      },
    },
  },
  // ── Reusable response objects ───────────────────────────────────────────────
  responses: {
    Unauthorized: {
      description: '401 – Token missing, expired, or invalid.',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
    },
    Forbidden: {
      description: '403 – Insufficient role or pending approval.',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
    },
    NotFound: {
      description: '404 – Resource not found.',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
    },
    BadRequest: {
      description: '400 – Validation failure.',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
    },
    Conflict: {
      description: '409 – State conflict or duplicate record.',
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
    },
  },
  // ── Reusable parameters ────────────────────────────────────────────────────
  parameters: {
    mongoId: {
      name: 'id',
      in: 'path',
      required: true,
      schema: { type: 'string', pattern: '^[a-f\\d]{24}$' },
      description: 'MongoDB ObjectId',
    },
    pageParam: {
      name: 'page',
      in: 'query',
      schema: { type: 'integer', minimum: 1, default: 1 },
    },
    limitParam: {
      name: 'limit',
      in: 'query',
      schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
    },
    searchParam: {
      name: 'search',
      in: 'query',
      schema: { type: 'string', maxLength: 100 },
    },
  },
};

// ─── Path definitions ─────────────────────────────────────────────────────────

const paths = {

  // ═══════════════════════════════════════════════════════════════════════════
  // HEALTH
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/health': {
    get: {
      tags: ['Health'],
      summary: 'Service health check',
      description: 'Returns 200 when the database is connected, 503 when it is not.  No authentication required.',
      operationId: 'getHealth',
      responses: {
        200: {
          description: 'Backend healthy.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'DocCare backend is running' },
                  database: { type: 'string', enum: ['connected', 'disconnected'] },
                },
              },
            },
          },
        },
        503: { description: 'Database disconnected.' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTH – public user flows  (mounted at /api/auth)
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/auth/signup': {
    post: {
      tags: ['Authentication'],
      summary: 'Register a new user (doctor, receptionist, or patient)',
      description:
        '**Doctor / receptionist**: creates account with `approvalStatus: pending`. ' +
        '**Patient**: initiates an MSG91 OTP challenge; the account is not created until `/signup/verify-otp` succeeds.',
      operationId: 'signup',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['role', 'fullName', 'email', 'mobile', 'password', 'termsAccepted'],
              properties: {
                role: { type: 'string', enum: ['patient', 'doctor', 'receptionist'] },
                fullName: { type: 'string', minLength: 2, maxLength: 120 },
                email: { type: 'string', format: 'email' },
                mobile: { type: 'string', description: 'E.164 format, e.g. +919876543210' },
                password: { type: 'string', format: 'password', minLength: 8, maxLength: 128 },
                termsAccepted: { type: 'boolean', enum: [true] },
                // doctor-specific
                registrationNumber: { type: 'string', description: 'Required for role=doctor' },
                specialization: { type: 'string', description: 'Required for role=doctor' },
                qualifications: { type: 'string', description: 'Required for role=doctor' },
                experience: { type: 'integer', minimum: 0, maximum: 70, description: 'Required for role=doctor' },
                hospital: { type: 'string', description: 'Required for role=doctor and role=receptionist' },
                // receptionist-specific
                employeeId: { type: 'string', description: 'Required for role=receptionist' },
                department: { type: 'string', description: 'Required for role=receptionist' },
                shiftTiming: {
                  type: 'string',
                  enum: ['Morning', 'Afternoon', 'Night', 'Rotating'],
                  description: 'Required for role=receptionist',
                },
                // patient-specific
                dateOfBirth: { type: 'string', format: 'date', description: 'Required for role=patient' },
                gender: {
                  type: 'string',
                  enum: ['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'],
                  description: 'Required for role=patient',
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Doctor or receptionist account created (pending approval).',
          content: { 'application/json': { schema: { type: 'object', properties: { success: { type: 'boolean' }, user: { $ref: '#/components/schemas/PublicUser' } } } } },
        },
        202: {
          description: 'Patient OTP challenge initiated.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  message: { type: 'string' },
                  challengeId: { type: 'string' },
                  expiresInSeconds: { type: 'integer' },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        429: { description: 'Rate limited.' },
      },
    },
  },

  '/api/auth/signup/verify-otp': {
    post: {
      tags: ['Authentication'],
      summary: 'Verify patient signup OTP and create account',
      operationId: 'verifySignupOtp',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['challengeId', 'accessToken'],
              properties: {
                challengeId: { type: 'string' },
                accessToken: { type: 'string', description: 'MSG91 widget access token' },
                testOtp: { type: 'string', description: 'Test-only OTP bypass (non-production)' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Patient account created.' },
        400: { $ref: '#/components/responses/BadRequest' },
        410: { description: 'OTP challenge expired.' },
      },
    },
  },

  '/api/auth/signup/resend-otp': {
    post: {
      tags: ['Authentication'],
      summary: 'Resend patient signup OTP',
      operationId: 'resendSignupOtp',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['challengeId'], properties: { challengeId: { type: 'string' } } },
          },
        },
      },
      responses: {
        200: { description: 'OTP resent.' },
        400: { $ref: '#/components/responses/BadRequest' },
        429: { description: 'Rate limited.' },
      },
    },
  },

  '/api/auth/login': {
    post: {
      tags: ['Authentication'],
      summary: 'Sign in (all roles except admin)',
      description:
        'Patient login may return `requiresOtp: true`, in which case complete the flow with `POST /api/auth/verify-otp`. ' +
        'On success an `HttpOnly` cookie named `doccare_token` is set.  The JWT is also returned in the response so it can be pasted into the Swagger Authorize dialog.',
      operationId: 'login',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email' },
                password: { type: 'string', format: 'password' },
                rememberMe: { type: 'boolean', default: false },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Authenticated (or OTP challenge issued for patient).',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  authenticated: { type: 'boolean' },
                  requiresOtp: { type: 'boolean' },
                  user: { $ref: '#/components/schemas/SessionUser' },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { description: 'Invalid credentials.' },
        429: { description: 'Rate limited.' },
      },
    },
  },

  '/api/auth/signin': {
    post: {
      tags: ['Authentication'],
      summary: 'Alias for POST /api/auth/login',
      operationId: 'signin',
      requestBody: { $ref: '#/paths/~1api~1auth~1login/post/requestBody' },
      responses: { 200: { description: 'See /api/auth/login.' } },
    },
  },

  '/api/auth/verify-otp': {
    post: {
      tags: ['Authentication'],
      summary: 'Complete patient two-factor login with MSG91 OTP',
      operationId: 'verifyLoginOtp',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['challengeId', 'accessToken'],
              properties: {
                challengeId: { type: 'string' },
                accessToken: { type: 'string' },
                testOtp: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Authenticated. JWT cookie set.' },
        400: { $ref: '#/components/responses/BadRequest' },
        410: { description: 'OTP challenge expired.' },
        429: { description: 'Rate limited.' },
      },
    },
  },

  '/api/auth/resend-otp': {
    post: {
      tags: ['Authentication'],
      summary: 'Resend patient two-factor login OTP',
      operationId: 'resendLoginOtp',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: { type: 'object', required: ['challengeId'], properties: { challengeId: { type: 'string' } } },
          },
        },
      },
      responses: {
        200: { description: 'OTP resent.' },
        429: { description: 'Rate limited.' },
      },
    },
  },

  '/api/auth/session': {
    get: {
      tags: ['Authentication'],
      summary: 'Get current session user',
      description: 'Returns the authenticated user object. Use this to check whether a stored token is still valid.',
      operationId: 'getSession',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Session valid.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  authenticated: { type: 'boolean' },
                  requiresApproval: { type: 'boolean' },
                  user: { $ref: '#/components/schemas/SessionUser' },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },

  '/api/auth/signout': {
    post: {
      tags: ['Authentication'],
      summary: 'Sign out (clears JWT cookie)',
      description: 'Returns 204 and clears the `doccare_token` cookie. No authentication required — succeeds even if the token is already expired.',
      operationId: 'signout',
      responses: { 204: { description: 'Signed out.' } },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // REGISTRATION CATALOG  (public)
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/catalog/specializations': {
    get: {
      tags: ['Catalog'],
      summary: 'List active specializations for the signup form',
      description: 'Public endpoint. Returns only `isActive: true` items.',
      operationId: 'catalogSpecializations',
      responses: {
        200: {
          description: 'Specialization list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  specializations: { type: 'array', items: { $ref: '#/components/schemas/Specialization' } },
                },
              },
            },
          },
        },
      },
    },
  },

  '/api/catalog/departments': {
    get: {
      tags: ['Catalog'],
      summary: 'List active departments for the signup form',
      description: 'Public endpoint. Returns only `isActive: true` items.',
      operationId: 'catalogDepartments',
      responses: {
        200: {
          description: 'Department list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  departments: { type: 'array', items: { $ref: '#/components/schemas/Department' } },
                },
              },
            },
          },
        },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DOCTOR – public directory
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/doctors': {
    get: {
      tags: ['Doctor – Public Directory'],
      summary: 'List approved, active doctors',
      description:
        'Public endpoint (no auth). Returns doctors with `approvalStatus: approved` and `accountStatus: active` who have a `DoctorProfile` document. ' +
        'Consultation fee and profile photo are optional. ' +
        'All filter parameters are optional.',
      operationId: 'listDoctors',
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 12 } },
        { name: 'search', in: 'query', schema: { type: 'string', maxLength: 100 }, description: 'Doctor name search' },
        { name: 'specialization', in: 'query', schema: { type: 'string' }, description: 'Exact specialization (case-insensitive)' },
        { name: 'location', in: 'query', schema: { type: 'string' }, description: 'Partial match on clinicAddress' },
        { name: 'minExperience', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 70 } },
        { name: 'maxExperience', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 70 } },
        { name: 'minFee', in: 'query', schema: { type: 'number', minimum: 0 } },
        { name: 'maxFee', in: 'query', schema: { type: 'number', minimum: 0 } },
        { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['name', 'fee-low', 'fee-high'], default: 'name' } },
      ],
      responses: {
        200: {
          description: 'Paginated doctor list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  doctors: { type: 'array', items: { $ref: '#/components/schemas/DoctorPublicProfile' } },
                  pagination: { $ref: '#/components/schemas/Pagination' },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
      },
    },
  },

  '/api/doctors/{id}': {
    get: {
      tags: ['Doctor – Public Directory'],
      summary: 'Get a single doctor public profile by DoctorProfile ID',
      description: 'Public endpoint. Returns 404 for pending, rejected, or suspended doctors.',
      operationId: 'getDoctorById',
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: {
          description: 'Doctor profile.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' }, doctor: { $ref: '#/components/schemas/DoctorPublicProfile' } },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/doctors/{id}/availability': {
    get: {
      tags: ['Doctor – Public Directory'],
      summary: 'Get available 30-minute time slots for a given date',
      description: 'Public endpoint. Returns only slots within the doctor\'s published availability that are not already booked.',
      operationId: 'getDoctorAvailability',
      parameters: [
        { $ref: '#/components/parameters/mongoId' },
        {
          name: 'date',
          in: 'query',
          required: true,
          schema: { type: 'string', format: 'date', example: '2025-08-25' },
          description: 'YYYY-MM-DD. Must be today or future.',
        },
      ],
      responses: {
        200: {
          description: 'Available 30-minute slots.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  availability: {
                    type: 'object',
                    properties: {
                      date: { type: 'string', format: 'date' },
                      slots: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            startTime: { type: 'string', example: '09:00' },
                            endTime: { type: 'string', example: '09:30' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DOCTOR – authenticated doctor workspace
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/doctors/dashboard': {
    get: {
      tags: ['Doctor – Dashboard'],
      summary: 'Doctor dashboard overview',
      description: 'Requires `role: doctor`. Returns appointment counts, upcoming appointments, and profile info.',
      operationId: 'getDoctorDashboard',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Dashboard data.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/doctors/me': {
    get: {
      tags: ['Doctor – Profile & Schedule'],
      summary: 'Get own doctor profile and schedule',
      description:
        'Requires `role: doctor`. Returns the caller\'s full profile and availability. ' +
        '`hasPublicProfile: false` means no DoctorProfile document exists yet — the doctor will not appear in the public directory.',
      operationId: 'getMyDoctorProfile',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Own doctor profile.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' }, doctor: { $ref: '#/components/schemas/DoctorMyProfile' } },
              },

              '/api/doctors/me/photo': {
                put: {
                  tags: ['Doctor – Profile & Schedule'],
                  summary: 'Upload or replace the authenticated doctor profile photo',
                  description: 'Requires an approved, active doctor. Accepts JPEG, PNG, or WebP images up to 2 MB.',
                  operationId: 'uploadMyDoctorPhoto',
                  security: [{ bearerAuth: [] }],
                  requestBody: {
                    required: true,
                    content: {
                      'multipart/form-data': {
                        schema: {
                          type: 'object',
                          required: ['photo'],
                          properties: {
                            photo: { type: 'string', format: 'binary', description: 'JPEG, PNG, or WebP; maximum 2 MB.' },
                          },
                        },
                      },
                    },
                  },
                  responses: {
                    200: { description: 'Photo saved.' },
                    400: { $ref: '#/components/responses/BadRequest' },
                    401: { $ref: '#/components/responses/Unauthorized' },
                    403: { $ref: '#/components/responses/Forbidden' },
                    413: { description: 'Photo exceeds 2 MB.' },
                    415: { description: 'Unsupported image MIME type or contents.' },
                  },
                },
                delete: {
                  tags: ['Doctor – Profile & Schedule'],
                  summary: 'Remove the authenticated doctor profile photo',
                  operationId: 'removeMyDoctorPhoto',
                  security: [{ bearerAuth: [] }],
                  responses: {
                    200: { description: 'Photo removed.' },
                    401: { $ref: '#/components/responses/Unauthorized' },
                    403: { $ref: '#/components/responses/Forbidden' },
                  },
                },
              },

              '/api/doctors/photo/{id}': {
                get: {
                  tags: ['Doctor – Profile & Schedule'],
                  summary: 'Get a public doctor profile photo',
                  description: 'Returns the photo only for an approved, active doctor. No authentication is required.',
                  operationId: 'getPublicDoctorProfilePhoto',
                  parameters: [{
                    name: 'id',
                    in: 'path',
                    required: true,
                    schema: { type: 'string' },
                    description: 'DoctorProfile identifier.',
                  }],
                  responses: {
                    200: { description: 'Doctor photo.', content: { 'image/jpeg': {}, 'image/png': {}, 'image/webp': {} } },
                    404: { $ref: '#/components/responses/NotFound' },
                  },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    put: {
      tags: ['Doctor – Profile & Schedule'],
      summary: 'Update own doctor profile or availability',
      description:
        'Requires `role: doctor` with `approvalStatus: approved`. ' +
        'Send any subset of the allowed fields. ' +
        'If no DoctorProfile exists yet, include `consultationFee` to create it in the same request (upsert). ' +
        'Availability is replaced atomically — send the full desired array.',
      operationId: 'updateMyDoctorProfile',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                consultationFee: { type: 'number', minimum: 0, description: 'Required if creating the profile for the first time.' },
                about: { type: 'string', maxLength: 2000 },
                profileImage: { type: 'string', format: 'uri' },
                languages: { type: 'array', items: { type: 'string' }, maxItems: 20 },
                clinicAddress: { type: 'string', maxLength: 500 },
                consultationType: { type: 'string', enum: ['in-person', 'online', 'both'] },
                availability: {
                  type: 'array',
                  maxItems: 35,
                  items: { $ref: '#/components/schemas/AvailabilitySlot' },
                  description: 'Full replacement. No overlapping slots on the same day.',
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Updated profile.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' }, doctor: { $ref: '#/components/schemas/DoctorMyProfile' } },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/doctors/profile': {
    post: {
      tags: ['Doctor – Profile & Schedule'],
      summary: 'Create or overwrite the doctor public profile (upsert)',
      description:
        'Requires `role: doctor` with `approvalStatus: approved`. ' +
        '`consultationFee` is mandatory. A second POST updates the existing profile rather than creating a duplicate.',
      operationId: 'createDoctorProfile',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['consultationFee'],
              properties: {
                consultationFee: { type: 'number', minimum: 0 },
                about: { type: 'string', maxLength: 2000 },
                profileImage: { type: 'string', format: 'uri' },
                languages: { type: 'array', items: { type: 'string' } },
                clinicAddress: { type: 'string', maxLength: 500 },
                consultationType: { type: 'string', enum: ['in-person', 'online', 'both'] },
                availability: { type: 'array', items: { $ref: '#/components/schemas/AvailabilitySlot' } },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Profile created.' },
        200: { description: 'Profile updated (profile already existed).' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // PATIENT
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/patients/dashboard': {
    get: {
      tags: ['Patient'],
      summary: 'Patient dashboard',
      description: 'Requires `role: patient`.',
      operationId: 'getPatientDashboard',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Patient dashboard data.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/patients/me': {
    get: {
      tags: ['Patient'],
      summary: 'Get own patient profile',
      description: 'Requires `role: patient`.',
      operationId: 'getPatientProfile',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Patient profile.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  patient: {
                    type: 'object',
                    properties: {
                      _id: { type: 'string' },
                      fullName: { type: 'string' },
                      email: { type: 'string' },
                      mobile: { type: 'string' },
                      dateOfBirth: { type: 'string', format: 'date' },
                      gender: { type: 'string' },
                      accountStatus: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    put: {
      tags: ['Patient'],
      summary: 'Update own patient profile',
      description: 'Requires `role: patient`. Allowed fields: `fullName`, `dateOfBirth`, `gender`.',
      operationId: 'updatePatientProfile',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                fullName: { type: 'string', minLength: 2, maxLength: 120 },
                dateOfBirth: { type: 'string', format: 'date', description: 'Must be in the past' },
                gender: { type: 'string', enum: ['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'] },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Updated patient profile.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/patients': {
    get: {
      tags: ['Patient'],
      summary: 'List patients (doctor / receptionist only)',
      description:
        'Requires `role: doctor` or `role: receptionist` with `approvalStatus: approved`. ' +
        'Returns only patients with a confirmed or completed appointment with the requesting doctor, or within the receptionist\'s hospital.',
      operationId: 'listPatients',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Name, email, or mobile' },
      ],
      responses: {
        200: { description: 'Patient list.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // RECEPTIONIST
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/receptionists/dashboard': {
    get: {
      tags: ['Receptionist'],
      summary: 'Receptionist dashboard',
      description: 'Requires `role: receptionist`.',
      operationId: 'getReceptionistDashboard',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Receptionist dashboard data.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/receptionists/me': {
    get: {
      tags: ['Receptionist'],
      summary: 'Get own receptionist profile',
      description: 'Requires `role: receptionist`.',
      operationId: 'getReceptionistProfile',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Receptionist profile.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  receptionist: {
                    type: 'object',
                    properties: {
                      fullName: { type: 'string' },
                      email: { type: 'string' },
                      mobile: { type: 'string' },
                      employeeId: { type: 'string' },
                      department: { type: 'string' },
                      hospitalName: { type: 'string' },
                      shiftTiming: { type: 'string' },
                      approvalStatus: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    put: {
      tags: ['Receptionist'],
      summary: 'Update own receptionist profile',
      description: 'Requires `role: receptionist`. Allowed fields: `fullName`, `department`, `shiftTiming`.',
      operationId: 'updateReceptionistProfile',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                fullName: { type: 'string', minLength: 2, maxLength: 120 },
                department: { type: 'string', description: 'Must be an active department name or ID' },
                shiftTiming: { type: 'string', enum: ['Morning', 'Afternoon', 'Night', 'Rotating'] },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Updated receptionist profile.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // APPOINTMENTS  (mounted at /api — no prefix)
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/appointments': {
    get: {
      tags: ['Appointments'],
      summary: 'List appointments for the authenticated user',
      description:
        'Requires authentication. ' +
        'Patients see only their own appointments. ' +
        'Doctors see their own appointments. ' +
        'Receptionists see appointments for doctors within their hospital.',
      operationId: 'listAppointments',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        {
          name: 'status',
          in: 'query',
          schema: { type: 'string', enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'] },
        },
      ],
      responses: {
        200: {
          description: 'Appointment list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  appointments: { type: 'array', items: { $ref: '#/components/schemas/Appointment' } },
                  pagination: { $ref: '#/components/schemas/Pagination' },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    post: {
      tags: ['Appointments'],
      summary: 'Book an appointment',
      description:
        'Requires `role: patient` or `role: receptionist`. ' +
        'The `doctorId` must be a **DoctorProfile `_id`** (the same ID returned by the directory). ' +
        'The slot must fall within the doctor\'s published availability and must not conflict with an existing booking.',
      operationId: 'createAppointment',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['doctorId', 'appointmentDate', 'startTime', 'endTime', 'reason'],
              properties: {
                doctorId: { type: 'string', description: 'DoctorProfile _id' },
                appointmentDate: { type: 'string', format: 'date', example: '2025-08-25' },
                startTime: { type: 'string', example: '09:00', description: 'HH:MM, 24-hour' },
                endTime: { type: 'string', example: '09:30', description: 'HH:MM, 24-hour' },
                type: { type: 'string', enum: ['consultation', 'follow-up', 'emergency'], default: 'consultation' },
                reason: { type: 'string', maxLength: 500 },
                patientId: { type: 'string', description: 'Required when role=receptionist' },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Appointment created.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' }, appointment: { $ref: '#/components/schemas/Appointment' } },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/appointments/{id}': {
    get: {
      tags: ['Appointments'],
      summary: 'Get a single appointment',
      description: 'Each role can only access appointments they own or manage.',
      operationId: 'getAppointment',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: {
          description: 'Appointment detail.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' }, appointment: { $ref: '#/components/schemas/Appointment' } },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/appointments/{id}/status': {
    patch: {
      tags: ['Appointments'],
      summary: 'Update appointment status (doctor / receptionist)',
      description:
        'Requires `role: doctor` or `role: receptionist`. ' +
        'Valid transitions: `pending → confirmed`, `pending → rejected`, `confirmed → completed` (doctor only).',
      operationId: 'updateAppointmentStatus',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['status'],
              properties: {
                status: { type: 'string', enum: ['confirmed', 'rejected', 'completed'] },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Status updated.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/appointments/{id}/cancel': {
    patch: {
      tags: ['Appointments'],
      summary: 'Cancel an appointment',
      description: 'Patient, doctor, or receptionist. Appointment must be `pending` or `confirmed`.',
      operationId: 'cancelAppointment',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: { reason: { type: 'string', maxLength: 500 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Appointment cancelled.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/appointments/{id}/reschedule': {
    patch: {
      tags: ['Appointments'],
      summary: 'Reschedule an appointment',
      description: 'Patient, doctor, or receptionist. Appointment must be `pending` or `confirmed`.',
      operationId: 'rescheduleAppointment',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['appointmentDate', 'startTime', 'endTime'],
              properties: {
                appointmentDate: { type: 'string', format: 'date' },
                startTime: { type: 'string', example: '10:00' },
                endTime: { type: 'string', example: '10:30' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Appointment rescheduled.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MEDICAL RECORDS
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/medical-records': {
    get: {
      tags: ['Medical Records'],
      summary: 'List medical records',
      description: 'Patient sees own records. Doctor sees records they created.',
      operationId: 'listMedicalRecords',
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: 'patientId', in: 'query', schema: { type: 'string' }, description: 'Filter by patient (doctor only)' },
      ],
      responses: {
        200: {
          description: 'Medical records.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  records: { type: 'array', items: { $ref: '#/components/schemas/MedicalRecord' } },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    post: {
      tags: ['Medical Records'],
      summary: 'Create a medical record (doctor only)',
      description: 'Requires `role: doctor` with approved status. Patient must have a confirmed/completed appointment with the doctor.',
      operationId: 'createMedicalRecord',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['patientId', 'recordType', 'title'],
              properties: {
                patientId: { type: 'string' },
                appointmentId: { type: 'string' },
                recordType: { type: 'string', example: 'lab-report' },
                title: { type: 'string' },
                description: { type: 'string' },
                diagnosis: { type: 'string' },
                treatmentNotes: { type: 'string' },
                attachments: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Medical record created.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/medical-records/{id}': {
    get: {
      tags: ['Medical Records'],
      summary: 'Get a single medical record',
      operationId: 'getMedicalRecord',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Medical record.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },

    put: {
      tags: ['Medical Records'],
      summary: 'Update a medical record (creating doctor only)',
      operationId: 'updateMedicalRecord',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                recordType: { type: 'string' },
                title: { type: 'string' },
                description: { type: 'string' },
                diagnosis: { type: 'string' },
                treatmentNotes: { type: 'string' },
                attachments: { type: 'array', items: { type: 'string' } },
                isConfidential: { type: 'boolean' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Updated record.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // PRESCRIPTIONS
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/prescriptions': {
    get: {
      tags: ['Prescriptions'],
      summary: 'List prescriptions',
      description: 'Patient sees own prescriptions. Doctor sees prescriptions they issued.',
      operationId: 'listPrescriptions',
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: 'patientId', in: 'query', schema: { type: 'string' }, description: 'Filter by patient (doctor only)' },
      ],
      responses: {
        200: {
          description: 'Prescriptions.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  prescriptions: { type: 'array', items: { $ref: '#/components/schemas/Prescription' } },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    post: {
      tags: ['Prescriptions'],
      summary: 'Create a prescription (doctor only)',
      operationId: 'createPrescription',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['patientId', 'medications'],
              properties: {
                patientId: { type: 'string' },
                appointmentId: { type: 'string' },
                medicalRecordId: { type: 'string' },
                medications: { type: 'array', items: { $ref: '#/components/schemas/Medication' }, minItems: 1 },
                diagnosis: { type: 'string' },
                notes: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Prescription created.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/prescriptions/{id}': {
    get: {
      tags: ['Prescriptions'],
      summary: 'Get a single prescription',
      operationId: 'getPrescription',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Prescription.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },

    put: {
      tags: ['Prescriptions'],
      summary: 'Update a prescription (issuing doctor only)',
      operationId: 'updatePrescription',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                medications: { type: 'array', items: { $ref: '#/components/schemas/Medication' } },
                diagnosis: { type: 'string' },
                notes: { type: 'string' },
                isActive: { type: 'boolean' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Updated prescription.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // NOTIFICATIONS
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/notifications': {
    get: {
      tags: ['Notifications'],
      summary: 'List notifications for the authenticated user',
      description: 'Requires `role: patient`, `doctor`, or `receptionist`.',
      operationId: 'listNotifications',
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: 'unread', in: 'query', schema: { type: 'boolean' }, description: 'Filter to unread only' },
      ],
      responses: {
        200: {
          description: 'Notification list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  notifications: { type: 'array', items: { $ref: '#/components/schemas/Notification' } },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/notifications/unread-count': {
    get: {
      tags: ['Notifications'],
      summary: 'Get unread notification count',
      operationId: 'getUnreadNotificationCount',
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: 'Unread count.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { success: { type: 'boolean' }, count: { type: 'integer' } },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },

  '/api/notifications/read-all': {
    patch: {
      tags: ['Notifications'],
      summary: 'Mark all notifications as read',
      operationId: 'markAllNotificationsRead',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'All notifications marked read.' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },

  '/api/notifications/{id}/read': {
    patch: {
      tags: ['Notifications'],
      summary: 'Mark a notification as read',
      operationId: 'markNotificationRead',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Notification marked read.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/notifications/{id}': {
    delete: {
      tags: ['Notifications'],
      summary: 'Delete a notification',
      operationId: 'deleteNotification',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        204: { description: 'Deleted.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // SUPPORT
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/support/contact': {
    post: {
      tags: ['Support'],
      summary: 'Submit a contact enquiry',
      description: 'Public endpoint. No authentication required.',
      operationId: 'submitContactEnquiry',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'subject', 'message'],
              properties: {
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                mobile: { type: 'string' },
                category: { type: 'string', default: 'general', example: 'billing' },
                subject: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Enquiry submitted.' },
        400: { $ref: '#/components/responses/BadRequest' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN AUTH
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/auth/login': {
    post: {
      tags: ['Admin – Authentication'],
      summary: 'Admin sign in',
      description: 'Sets an `HttpOnly` JWT cookie. Rate-limited.',
      operationId: 'adminLogin',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email' },
                password: { type: 'string', format: 'password' },
                rememberMe: { type: 'boolean', default: false },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'Authenticated.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  authenticated: { type: 'boolean' },
                  user: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      fullName: { type: 'string' },
                      email: { type: 'string' },
                      role: { type: 'string', enum: ['admin'] },
                    },
                  },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { description: 'Invalid credentials.' },
        429: { description: 'Rate limited.' },
      },
    },
  },

  '/api/admin/auth/logout': {
    post: {
      tags: ['Admin – Authentication'],
      summary: 'Admin sign out',
      operationId: 'adminLogout',
      responses: { 204: { description: 'Signed out.' } },
    },
  },

  '/api/admin/auth/session': {
    get: {
      tags: ['Admin – Authentication'],
      summary: 'Get current admin session',
      operationId: 'getAdminSession',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Admin session.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN PROFILE
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/profile': {
    get: {
      tags: ['Admin – Profile'],
      summary: 'Get admin profile',
      operationId: 'getAdminProfile',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Admin profile.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    put: {
      tags: ['Admin – Profile'],
      summary: 'Update admin display name',
      operationId: 'updateAdminProfile',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['fullName'],
              properties: { fullName: { type: 'string', minLength: 2, maxLength: 120 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Profile updated.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/admin/password': {
    put: {
      tags: ['Admin – Profile'],
      summary: 'Change admin password',
      operationId: 'updateAdminPassword',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['currentPassword', 'newPassword'],
              properties: {
                currentPassword: { type: 'string', format: 'password' },
                newPassword: {
                  type: 'string',
                  format: 'password',
                  description: '8–128 chars, must include uppercase, lowercase, digit, and symbol.',
                },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Password changed.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN DASHBOARD
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/dashboard': {
    get: {
      tags: ['Admin – Dashboard'],
      summary: 'Admin dashboard with KPIs, analytics, and pending approvals',
      description: 'Requires `role: admin`.',
      operationId: 'getAdminDashboard',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Dashboard data.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – DOCTOR MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/doctors': {
    get: {
      tags: ['Admin – Doctor Management'],
      summary: 'List all doctors (admin view)',
      operationId: 'adminListDoctors',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        { $ref: '#/components/parameters/searchParam' },
        { name: 'approvalStatus', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'rejected'] } },
        { name: 'accountStatus', in: 'query', schema: { type: 'string', enum: ['active', 'suspended'] } },
        { name: 'specialization', in: 'query', schema: { type: 'string' } },
      ],
      responses: {
        200: {
          description: 'Doctor list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  users: { type: 'array', items: { $ref: '#/components/schemas/StaffUser' } },
                  pagination: { $ref: '#/components/schemas/Pagination' },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/admin/doctors/{id}': {
    get: {
      tags: ['Admin – Doctor Management'],
      summary: 'Get doctor detail including DoctorProfile',
      operationId: 'adminGetDoctor',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Doctor with optional DoctorProfile.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/admin/doctors/{id}/profile': {
    delete: {
      tags: ['Admin – Doctor Management'],
      summary: 'Delete a doctor profile only',
      description:
        'Requires an authenticated Admin account. Deletes only the matching MongoDB DoctorProfile document. ' +
        'The linked Doctor User account remains unchanged and is not deleted.',
      operationId: 'deleteDoctorProfile',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: {
          description: 'DoctorProfile deleted; linked User preserved.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Doctor profile deleted successfully.' },
                  userId: { type: 'string', example: '664c1f2a3b4e5f6789abcdef' },
                  deletedProfileId: { type: 'string', example: '664c1f2a3b4e5f6789abcdea' },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        500: {
          description: '500 – Unexpected server error.',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
        },
      },
    },
  },

  '/api/admin/doctors/{id}/approve': {
    post: {
      tags: ['Admin – Doctor Management'],
      summary: 'Approve a pending doctor',
      description: 'Sets `approvalStatus: approved`. Doctor must be `pending` and have all required fields.',
      operationId: 'approveDoctor',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        content: {
          'application/json': {
            schema: { type: 'object', properties: { reason: { type: 'string' } } },
          },
        },
      },
      responses: {
        200: { description: 'Doctor approved.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/doctors/{id}/reject': {
    post: {
      tags: ['Admin – Doctor Management'],
      summary: 'Reject a pending doctor',
      operationId: 'rejectDoctor',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Doctor rejected.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/doctors/{id}/suspend': {
    post: {
      tags: ['Admin – Doctor Management'],
      summary: 'Suspend an approved, active doctor',
      operationId: 'suspendDoctor',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Doctor suspended.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/doctors/{id}/reactivate': {
    post: {
      tags: ['Admin – Doctor Management'],
      summary: 'Reactivate a suspended doctor',
      operationId: 'reactivateDoctor',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Doctor reactivated.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/doctors/{id}/specialization': {
    put: {
      tags: ['Admin – Doctor Management'],
      summary: 'Assign a canonical specialization to a doctor',
      operationId: 'assignDoctorSpecialization',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['specializationId'],
              properties: { specializationId: { type: 'string', description: 'Active Specialization _id' } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Specialization assigned.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – RECEPTIONIST MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/receptionists': {
    get: {
      tags: ['Admin – Receptionist Management'],
      summary: 'List all receptionists',
      operationId: 'adminListReceptionists',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        { $ref: '#/components/parameters/searchParam' },
        { name: 'approvalStatus', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'rejected'] } },
        { name: 'accountStatus', in: 'query', schema: { type: 'string', enum: ['active', 'suspended'] } },
      ],
      responses: {
        200: { description: 'Receptionist list.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/admin/receptionists/{id}': {
    get: {
      tags: ['Admin – Receptionist Management'],
      summary: 'Get receptionist detail',
      operationId: 'adminGetReceptionist',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Receptionist detail.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/admin/receptionists/{id}/approve': {
    post: {
      tags: ['Admin – Receptionist Management'],
      summary: 'Approve a pending receptionist',
      operationId: 'approveReceptionist',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Receptionist approved.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/receptionists/{id}/reject': {
    post: {
      tags: ['Admin – Receptionist Management'],
      summary: 'Reject a pending receptionist',
      operationId: 'rejectReceptionist',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Receptionist rejected.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/receptionists/{id}/suspend': {
    post: {
      tags: ['Admin – Receptionist Management'],
      summary: 'Suspend an approved receptionist',
      operationId: 'suspendReceptionist',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Receptionist suspended.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/receptionists/{id}/reactivate': {
    post: {
      tags: ['Admin – Receptionist Management'],
      summary: 'Reactivate a suspended receptionist',
      operationId: 'reactivateReceptionist',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Receptionist reactivated.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – PATIENT MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/patients': {
    get: {
      tags: ['Admin – Patient Management'],
      summary: 'List all patients',
      operationId: 'adminListPatients',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        { $ref: '#/components/parameters/searchParam' },
        { name: 'accountStatus', in: 'query', schema: { type: 'string', enum: ['active', 'suspended'] } },
      ],
      responses: {
        200: { description: 'Patient list.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/admin/patients/{id}': {
    get: {
      tags: ['Admin – Patient Management'],
      summary: 'Get patient detail with appointment summary',
      operationId: 'adminGetPatient',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Patient detail.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/admin/patients/{id}/status': {
    patch: {
      tags: ['Admin – Patient Management'],
      summary: 'Activate or suspend a patient account',
      operationId: 'updatePatientStatus',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['status', 'reason'],
              properties: {
                status: { type: 'string', enum: ['active', 'suspended'] },
                reason: { type: 'string', minLength: 3, maxLength: 1000 },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Patient status updated.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – APPOINTMENT MANAGEMENT
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/appointments': {
    get: {
      tags: ['Admin – Appointments'],
      summary: 'List all appointments (admin view)',
      operationId: 'adminListAppointments',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        { $ref: '#/components/parameters/searchParam' },
        { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'] } },
        { name: 'patientId', in: 'query', schema: { type: 'string' } },
        { name: 'doctorId', in: 'query', schema: { type: 'string' } },
        { name: 'dateFrom', in: 'query', schema: { type: 'string', format: 'date' } },
        { name: 'dateTo', in: 'query', schema: { type: 'string', format: 'date' } },
      ],
      responses: {
        200: { description: 'Appointment list.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },

  '/api/admin/appointments/{id}': {
    get: {
      tags: ['Admin – Appointments'],
      summary: 'Get appointment detail (admin view)',
      operationId: 'adminGetAppointment',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      responses: {
        200: { description: 'Appointment detail.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  '/api/admin/appointments/{id}/cancel': {
    patch: {
      tags: ['Admin – Appointments'],
      summary: 'Cancel any pending or confirmed appointment (admin override)',
      operationId: 'adminCancelAppointment',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['reason'],
              properties: { reason: { type: 'string', minLength: 3, maxLength: 1000 } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Appointment cancelled.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – SPECIALIZATIONS
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/specializations': {
    get: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'List all specializations',
      operationId: 'adminListSpecializations',
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: 'isActive', in: 'query', schema: { type: 'boolean' } },
      ],
      responses: {
        200: {
          description: 'Specialization list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  items: { type: 'array', items: { $ref: '#/components/schemas/Specialization' } },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    post: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'Create a specialization',
      operationId: 'createSpecialization',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name'],
              properties: {
                name: { type: 'string', minLength: 2, maxLength: 100 },
                description: { type: 'string', maxLength: 500 },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Specialization created.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/specializations/{id}': {
    put: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'Update a specialization name or description',
      operationId: 'updateSpecialization',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string', minLength: 2, maxLength: 100 },
                description: { type: 'string', maxLength: 500 },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Specialization updated.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/specializations/{id}/status': {
    patch: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'Enable or disable a specialization',
      operationId: 'updateSpecializationStatus',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['isActive'],
              properties: { isActive: { type: 'boolean' } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Status updated.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – DEPARTMENTS
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/departments': {
    get: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'List all departments',
      operationId: 'adminListDepartments',
      security: [{ bearerAuth: [] }],
      parameters: [
        { name: 'isActive', in: 'query', schema: { type: 'boolean' } },
      ],
      responses: {
        200: {
          description: 'Department list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  items: { type: 'array', items: { $ref: '#/components/schemas/Department' } },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },

    post: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'Create a department',
      operationId: 'createDepartment',
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name'],
              properties: {
                name: { type: 'string', minLength: 2, maxLength: 100 },
                description: { type: 'string', maxLength: 500 },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Department created.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/departments/{id}': {
    put: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'Update a department',
      operationId: 'updateDepartment',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string', minLength: 2, maxLength: 100 },
                description: { type: 'string', maxLength: 500 },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Department updated.' },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },

  '/api/admin/departments/{id}/status': {
    patch: {
      tags: ['Admin – Specializations & Departments'],
      summary: 'Enable or disable a department',
      operationId: 'updateDepartmentStatus',
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: '#/components/parameters/mongoId' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['isActive'],
              properties: { isActive: { type: 'boolean' } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Status updated.' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN – AUDIT LOGS
  // ═══════════════════════════════════════════════════════════════════════════
  '/api/admin/audit-logs': {
    get: {
      tags: ['Admin – Audit Logs'],
      summary: 'List admin audit logs',
      operationId: 'listAuditLogs',
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: '#/components/parameters/pageParam' },
        { $ref: '#/components/parameters/limitParam' },
        {
          name: 'targetType',
          in: 'query',
          schema: { type: 'string', enum: ['user', 'appointment', 'specialization', 'department'] },
        },
        { name: 'action', in: 'query', schema: { type: 'string' }, description: 'Partial action name filter' },
      ],
      responses: {
        200: {
          description: 'Audit log list.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean' },
                  logs: { type: 'array', items: { $ref: '#/components/schemas/AuditLog' } },
                  pagination: { $ref: '#/components/schemas/Pagination' },
                },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
};

// ─── Assemble OpenAPI document ────────────────────────────────────────────────

const definition = {
  openapi: '3.0.3',
  info: {
    title: 'DocCare API',
    version: '1.0.0',
    description: `
## DocCare Hospital Management System – REST API

Interactive documentation for the DocCare backend.  All routes listed here
match the Express router definitions exactly.

### Authentication

Most endpoints require a JWT Bearer token.  To test them:

1. Call **POST /api/auth/login** (users) or **POST /api/admin/auth/login** (admin).
2. The server sets an \`HttpOnly\` cookie automatically for browser sessions.
3. For Swagger testing, copy the token from the login response (if your browser
   allows reading it, or use the test environment) and click **Authorize → Bearer**.

### Role access summary

| Endpoint group | Required role(s) |
|---|---|
| Public directory, catalog, health | None |
| Auth (login, signup, session) | None |
| Patient profile & appointments | \`patient\` |
| Doctor profile, schedule, appointments | \`doctor\` (approved) |
| Receptionist profile & appointments | \`receptionist\` (approved) |
| Admin dashboard & management | \`admin\` |

### Note on cookie-based auth

The backend issues JWT tokens as \`HttpOnly\` cookies (\`doccare_token\`).  When
running Swagger UI on the same origin the cookie is attached automatically.
For cross-origin testing paste the raw token into the Authorize dialog.
    `.trim(),
    contact: { name: 'DocCare Engineering' },
  },
  servers: [
    { url: '', description: 'Same origin (development proxy or deployed backend)' },
  ],
  tags: [
    { name: 'Health', description: 'Service liveness check' },
    { name: 'Authentication', description: 'Sign-up, sign-in, OTP, session management' },
    { name: 'Catalog', description: 'Public lists of specializations and departments for registration forms' },
    { name: 'Doctor – Public Directory', description: 'Public doctor search, profiles, and availability slots' },
    { name: 'Doctor – Dashboard', description: 'Doctor-role dashboard data' },
    { name: 'Doctor – Profile & Schedule', description: 'Authenticated doctor profile and weekly availability management' },
    { name: 'Patient', description: 'Patient profile and appointment access' },
    { name: 'Receptionist', description: 'Receptionist profile and clinic coordination' },
    { name: 'Appointments', description: 'Booking, status updates, cancel, reschedule' },
    { name: 'Medical Records', description: 'Clinical notes and records (doctor + patient)' },
    { name: 'Prescriptions', description: 'Doctor-issued prescriptions' },
    { name: 'Notifications', description: 'In-app notifications for all clinical roles' },
    { name: 'Support', description: 'Public contact form' },
    { name: 'Admin – Authentication', description: 'Admin login and session' },
    { name: 'Admin – Profile', description: 'Admin profile and password management' },
    { name: 'Admin – Dashboard', description: 'KPIs, analytics, and pending approval queues' },
    { name: 'Admin – Doctor Management', description: 'Approve / reject / suspend / reactivate doctors' },
    { name: 'Admin – Receptionist Management', description: 'Approve / reject / suspend / reactivate receptionists' },
    { name: 'Admin – Patient Management', description: 'View and manage patient accounts' },
    { name: 'Admin – Appointments', description: 'Admin-level appointment oversight and cancellation' },
    { name: 'Admin – Specializations & Departments', description: 'Master data management' },
    { name: 'Admin – Audit Logs', description: 'Immutable audit trail of admin actions' },
  ],
  components,
  paths,
};

// swagger-jsdoc validates and resolves the definition even when no source
// files are scanned (apis: []).
const spec = swaggerJsdoc({
  definition,
  apis: [],
});

export default spec;
