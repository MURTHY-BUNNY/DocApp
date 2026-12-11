import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { isDatabaseConnected } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import clinicalRoutes from './routes/clinicalRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import receptionistRoutes from './routes/receptionistRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import registrationCatalogRoutes from './routes/registrationCatalogRoutes.js';
import openApiSpec from './docs/openapi.js';

export function createApp() {
  const configuredClientUrl = process.env.CLIENT_URL?.trim();
  let clientOrigin;
  try {
    const parsedClientUrl = new URL(configuredClientUrl);
    if (!['http:', 'https:'].includes(parsedClientUrl.protocol)) throw new Error();
    clientOrigin = parsedClientUrl.origin;
  } catch {
    throw new Error('CLIENT_URL is missing or invalid. Set it in backend/.env.');
  }

  const app = express();

  // Keep Helmet's defaults for the main API; Swagger UI needs relaxed CSP on
  // its own paths because it inlines script initialisation.
  app.use(helmet());
  app.use(cors({
    origin: (origin, callback) => {
      callback(null, !origin || origin === clientOrigin);
    },
    credentials: true,
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // ── Swagger UI – relax CSP only for documentation paths ──────────────────
  app.use('/api-docs', (_req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; " +
      "base-uri 'self'; " +
      "form-action 'self'; " +
      "frame-ancestors 'self'; " +
      "object-src 'none'; " +
      "img-src 'self' data: https:; " +
      "font-src 'self' data: https:; " +
      "style-src 'self' 'unsafe-inline' https:; " +
      "script-src 'self' 'unsafe-inline'; " +
      "connect-src 'self'",
    );
    next();
  });

  // Raw JSON spec endpoint (useful for client code-generation tooling)
  app.get('/api-docs/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });

  // Interactive Swagger UI
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, {
    explorer: true,
    customSiteTitle: 'DocCare API Documentation',
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      filter: true,
      displayRequestDuration: true,
    },
  }));

  // ── Root HTML ─────────────────────────────────────────────────────────────
  app.get('/', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DocCare Backend</title></head>
  <body>
    <main>
      <h1>DocCare Backend</h1>
      <p>The DocCare API server is running.</p>
      <h2>Available endpoints</h2>
      <ul>
        <li><a href="/api">API information</a></li>
        <li><a href="/api/health">Health status</a></li>
        <li><a href="/api-docs">API documentation (Swagger UI)</a></li>
      </ul>
    </main>
  </body>
</html>`);
  });

  app.get('/api', (_req, res) => {
    res.json({
      success: true,
      name: 'DocCare API',
      documentation: 'GET /api-docs',
      routes: {
        health: 'GET /api/health',
        auth: {
          signup: 'POST /api/auth/signup',
          signin: 'POST /api/auth/signin',
          session: 'GET /api/auth/session',
          signout: 'POST /api/auth/signout',
          verifyOtp: 'POST /api/auth/verify-otp',
          resendOtp: 'POST /api/auth/resend-otp',
        },
        catalog: {
          specializations: 'GET /api/catalog/specializations',
          departments: 'GET /api/catalog/departments',
        },
        doctors: {
          directory: 'GET /api/doctors',
          profile: 'GET /api/doctors/:id',
          dashboard: 'GET /api/doctors/dashboard',
          createOrUpdateProfile: 'POST /api/doctors/profile',
          myProfile: 'GET /api/doctors/me',
          updateMyProfile: 'PUT /api/doctors/me',
        },
        patients: {
          dashboard: 'GET /api/patients/dashboard',
          myProfile: 'GET /api/patients/me',
          updateMyProfile: 'PUT /api/patients/me',
          directory: 'GET /api/patients',
        },
        receptionists: {
          dashboard: 'GET /api/receptionists/dashboard',
          myProfile: 'GET /api/receptionists/me',
          updateMyProfile: 'PUT /api/receptionists/me',
        },
        admin: {
          login: 'POST /api/admin/auth/login',
          logout: 'POST /api/admin/auth/logout',
          session: 'GET /api/admin/auth/session',
          dashboard: 'GET /api/admin/dashboard',
          profile: '/api/admin/profile',
          password: 'PUT /api/admin/password',
        },
        clinic: {
          appointments: '/api/appointments',
          medicalRecords: '/api/medical-records',
          prescriptions: '/api/prescriptions',
          notifications: '/api/notifications',
        },
      },
    });
  });

  app.use('/api/health', healthRoutes);

  app.use('/api', (req, res, next) => {
    const isStatelessSignOut = req.method === 'POST'
      && ['/auth/signout', '/admin/auth/logout'].includes(req.path);
    if (!isDatabaseConnected() && !isStatelessSignOut) {
      res.status(503).json({
        success: false,
        message: 'Database is unavailable. API requests cannot be served.',
        database: 'disconnected',
      });
      return;
    }
    next();
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/catalog', registrationCatalogRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/doctors', doctorRoutes);
  app.use('/api', clinicalRoutes);
  app.use('/api/patients', patientRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/receptionists', receptionistRoutes);

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const isValidationError = error?.name === 'ValidationError';
    const isCastError = error?.name === 'CastError';
    const isDuplicateError = error?.code === 11000;
    const inferredStatus = isValidationError || isCastError ? 400 : isDuplicateError ? 409 : 500;
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
      ? error.status
      : inferredStatus;
    if (status >= 500 && !error.isOperational) console.error(error);

    const response = {
      success: false,
      message: status >= 500
        ? 'An unexpected server error occurred.'
        : isValidationError
          ? 'Request data failed validation.'
          : isCastError
            ? 'A request value is invalid.'
            : isDuplicateError
              ? 'A record with the provided details already exists.'
              : error.message,
    };
    if (typeof error.code === 'string') response.code = error.code;
    if (isValidationError) {
      response.code = 'VALIDATION_ERROR';
      response.errors = Object.values(error.errors || {}).map(validation => ({
        field: validation.path,
        message: validation.message,
      }));
    } else if (isCastError) {
      response.code = 'INVALID_VALUE';
      response.errors = [{ field: error.path, message: 'A request value has an invalid format.' }];
    } else if (isDuplicateError) {
      response.code = 'DUPLICATE_RECORD';
    }
    if (error.field) {
      response.errors = [{ field: error.field, message: error.message }];
    }

    res.status(status).json(response);
  });

  return app;
}
