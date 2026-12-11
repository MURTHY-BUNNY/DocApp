import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { isDatabaseConnected } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import clinicalRoutes from './routes/clinicalRoutes.js';
import patientRoutes from './routes/patientRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import receptionistRoutes from './routes/receptionistRoutes.js';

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
      </ul>
    </main>
  </body>
</html>`);
  });

  app.get('/api', (_req, res) => {
    res.json({
      success: true,
      name: 'DocCare API',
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
        doctors: {
          directory: 'GET /api/doctors',
          profile: 'GET /api/doctors/:id',
          createOrUpdateProfile: 'POST /api/doctors/profile',
          myProfile: 'GET /api/doctors/me',
          updateMyProfile: 'PUT /api/doctors/me',
        },
      },
    });
  });

  app.use('/api/health', healthRoutes);

  app.use('/api', (req, res, next) => {
    const isStatelessSignOut = req.method === 'POST' && req.path === '/auth/signout';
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

    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
      ? error.status
      : 500;
    if (status >= 500 && !error.isOperational) console.error(error);

    const response = {
      success: false,
      message: status >= 500 ? 'An unexpected server error occurred.' : error.message,
    };
    if (typeof error.code === 'string') response.code = error.code;
    if (error.field) {
      response.errors = [{ field: error.field, message: error.message }];
    }

    res.status(status).json(response);
  });

  return app;
}
