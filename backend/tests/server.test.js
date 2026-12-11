
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { createApp } from '../app.js';
import { formatMongoConnectionError, isDatabaseConnected } from '../config/db.js';

const clientUrl = 'http://localhost:5173';
let server;
let baseUrl;

before(async () => {
  process.env.CLIENT_URL = clientUrl;
  server = createServer(createApp());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve())
    );
  }
});

test('health endpoint reports the actual disconnected database state', async () => {
  assert.equal(isDatabaseConnected(), false);
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    success: false,
    message: 'DocCare backend is unhealthy',
    database: 'disconnected',
  });
});

test('root and API information endpoints are available without a database connection', async () => {
  const root = await fetch(`${baseUrl}/`);
  assert.equal(root.status, 200);
  assert.match(root.headers.get('content-type'), /text\/html/);
  assert.match(await root.text(), /DocCare Backend/);

  const api = await fetch(`${baseUrl}/api`);
  assert.equal(api.status, 200);
  assert.deepEqual(await api.json(), {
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

test('signout clears the authentication cookie while the database is unavailable', async () => {
  const response = await fetch(`${baseUrl}/api/auth/signout`, { method: 'POST' });
  assert.equal(response.status, 204);
  assert.match(response.headers.get('set-cookie'), /Expires=/i);
});

test('CORS allows the configured client and credentials', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: clientUrl },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), clientUrl);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
});

test('CORS does not allow an unconfigured origin', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://untrusted.example' },
  });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('CORS handles browser preflight requests', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    method: 'OPTIONS',
    headers: {
      Origin: clientUrl,
      'Access-Control-Request-Method': 'GET',
    },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), clientUrl);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
});

test('API requests are blocked while the database is disconnected', async () => {
  const response = await fetch(`${baseUrl}/api/not-implemented`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    success: false,
    message: 'Database is unavailable. API requests cannot be served.',
    database: 'disconnected',
  });
});

test('unknown non-API paths return a JSON 404 response', async () => {
  const response = await fetch(`${baseUrl}/not-implemented`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    message: 'Route not found: GET /not-implemented',
  });
});

test('malformed JSON is handled by the centralized error handler', async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"invalid"',
  });
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.success, false);
  assert.match(payload.message, /JSON|property|position/i);
});

test('MongoDB SRV DNS failures produce clear diagnostics without raw error details', () => {
  const error = Object.assign(new Error('querySrv ECONNREFUSED secret-user:secret-password@cluster.mongodb.net'), {
    code: 'ECONNREFUSED',
    syscall: 'querySrv',
  });
  const message = formatMongoConnectionError(error);
  assert.match(message, /DNS lookup was refused/);
  assert.match(message, /UDP\/TCP port 53/);
  assert.doesNotMatch(message, /secret-user|secret-password|cluster\.mongodb\.net/);
});

test('MongoDB socket timeouts point to outbound access and Atlas allowlisting', () => {
  const error = Object.assign(new Error('connection timed out'), {
    code: 'ETIMEDOUT',
    syscall: 'connect',
  });
  const message = formatMongoConnectionError(error);
  assert.match(message, /outbound network access/);
  assert.match(message, /Atlas Network Access IP allowlist/);
});

test('MongoDB URI diagnostics never expose credentials', () => {
  const error = Object.assign(new Error('Authentication failed for user secret-user'), {
    code: 18,
    name: 'MongoServerError',
  });
  const message = formatMongoConnectionError(error);
  assert.match(message, /authentication failed/i);
  assert.doesNotMatch(message, /secret-user/);
});
