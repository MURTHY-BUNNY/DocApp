import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import PatientOtpChallenge from '../models/PatientOtpChallenge.js';
import AdminAuditLog from '../models/AdminAuditLog.js';
import Specialization from '../models/Specialization.js';
import User from '../models/User.js';
import { doesVerifiedMobileMatch, hashLoginAttemptKey, hashPatientOtpChallenge } from '../services/patientOtpService.js';
import { signAccessToken } from '../utils/jwt.js';

const createdUserIds = [];
const createdSpecializationIds = [];
const TEST_JWT_SECRET = 'doccare-auth-integration-test-secret-0123456789';
let apiServer;
let authServer;
let baseUrl;
let authBaseUrl;

function uniqueMobile() {
  const digits = BigInt(`0x${randomBytes(7).toString('hex')}`).toString().slice(0, 14);
  return `+${digits}`;
}

function registrationData(role) {
  const suffix = randomBytes(8).toString('hex');
  return {
    role,
    fullName: `DocCare Auth Test ${role}`,
    email: `doccare-auth-${role}-${suffix}@example.com`,
    mobile: uniqueMobile(),
    password: `TestPass1!${suffix}`,
    termsAccepted: true,
    ...(role === 'doctor' ? {
      registrationNumber: `AUTH-REG-${suffix}`,
      specialization: 'Cardiology',
      qualifications: 'MBBS, MD',
      experience: 8,
      hospital: 'DocCare Auth Test Clinic',
    } : {}),
    ...(role === 'receptionist' ? {
      employeeId: `AUTH-EMP-${suffix}`,
      department: 'Front Desk',
      hospital: 'DocCare Auth Test Clinic',
      shiftTiming: 'Morning',
    } : {}),
    ...(role === 'patient' ? {
      dateOfBirth: '1990-04-03',
      gender: 'Prefer not to say',
    } : {}),
  };
}

async function postSignup(data) {
  const response = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return { status: response.status, body: await response.json() };
}

async function postLogin(data, route = 'login', headers = {}) {
  const response = await fetch(`${baseUrl}/api/auth/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
}

async function postOtp(data, route = 'verify-otp') {
  const response = await fetch(`${baseUrl}/api/auth/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
}

async function createRegisteredUser(role) {
  const data = registrationData(role);
  if (role === 'patient') {
    const user = await User.create({
      fullName: data.fullName,
      email: data.email,
      mobile: data.mobile,
      passwordHash: await bcrypt.hash(data.password, 4),
      role,
      termsAcceptedAt: new Date(),
      dateOfBirth: data.dateOfBirth,
      gender: data.gender,
    });
    createdUserIds.push(user.id);
    return { data, user };
  }

  // Doctor and Receptionist: create directly in DB (signup now requires OTP via HTTP)
  const roleFields = role === 'doctor'
    ? {
      registrationNumber: data.registrationNumber,
      specialization: data.specialization,
      qualifications: data.qualifications,
      experience: data.experience,
      hospitalName: data.hospital,
    }
    : {
      employeeId: data.employeeId,
      department: data.department,
      hospitalName: data.hospital,
      shiftTiming: data.shiftTiming,
    };
  const user = await User.create({
    fullName: data.fullName,
    email: data.email,
    mobile: data.mobile,
    passwordHash: await bcrypt.hash(data.password, 4),
    role,
    termsAcceptedAt: new Date(),
    approvalStatus: 'pending',
    ...roleFields,
  });
  createdUserIds.push(user.id);
  return { data, user };
}

async function createApprovedStaff(role = 'doctor') {
  const created = await createRegisteredUser(role);
  const update = await User.updateOne(
    { _id: created.user.id },
    { $set: { approvalStatus: 'approved' } },
  );
  assert.equal(update.modifiedCount, 1);
  return created;
}

// Complete staff login (password + OTP) using development test OTP mode.
// Requires DEV_TEST_OTP_ENABLED=true and DEV_TEST_STAFF_EMAIL set to data.email.
async function staffSignInWithOtp(data) {
  const challengeResponse = await postLogin({
    role: data.role || 'doctor',
    email: data.email,
    password: data.password,
    rememberMe: data.rememberMe,
  }, 'signin');
  assert.equal(challengeResponse.status, 200, `staffSignInWithOtp: login step status ${challengeResponse.status}`);
  assert.equal(challengeResponse.body.requiresOtp, true, 'staffSignInWithOtp: expected requiresOtp');
  assert.equal(challengeResponse.body.otpMode, 'development-test', 'staffSignInWithOtp: expected development-test otpMode');

  const otpResponse = await postOtp({
    challengeId: challengeResponse.body.challengeId,
    testOtp: '1234',
  }, 'verify-staff-otp');
  return { status: otpResponse.status, body: otpResponse.body, cookie: otpResponse.cookie };
}

function makeAuthTestServer() {
  const app = express();
  app.use(cookieParser());
  app.get('/doctor-only', authenticateToken, authorizeRoles('doctor'), (req, res) => {
    res.json({ user: { id: req.user.id, role: req.user.role } });
  });
  app.get('/admin-only', authenticateToken, authorizeRoles('admin'), (req, res) => {
    res.json({ user: { id: req.user.id, role: req.user.role } });
  });
  app.get('/any-authenticated-user', authenticateToken, (req, res) => {
    res.json({ user: req.user });
  });
  app.use((error, req, res, _next) => {
    res.status(error.status || 500).json({
      success: false,
      code: error.code,
      message: error.message,
    });
  });
  return createServer(app);
}

before(async () => {
  process.env.CLIENT_URL ||= 'http://localhost:5173';
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  process.env.JWT_EXPIRES_IN = '15m';
  process.env.MSG91_WIDGET_ID ||= 'test-widget-id';
  process.env.MSG91_WIDGET_PUBLIC_TOKEN ||= 'test-domain-restricted-widget-token';
  // Enable development test OTP for staff so integration tests can complete
  // the two-factor staff login flow without hitting MSG91.
  process.env.DEV_TEST_OTP_ENABLED = 'true';
  await connectDatabase();

  apiServer = createServer(createApp());
  authServer = makeAuthTestServer();
  for (const server of [apiServer, authServer]) {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  }
  baseUrl = `http://127.0.0.1:${apiServer.address().port}`;
  authBaseUrl = `http://127.0.0.1:${authServer.address().port}`;
});

after(async () => {
  for (const server of [apiServer, authServer]) {
    if (server?.listening) {
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
  if (createdUserIds.length) {
    await PatientOtpChallenge.deleteMany({ userId: { $in: createdUserIds } });
  }
  if (createdUserIds.length) await AdminAuditLog.deleteMany({ adminId: { $in: createdUserIds } });
  if (createdSpecializationIds.length) {
    await AdminAuditLog.deleteMany({ targetId: { $in: createdSpecializationIds } });
    await Specialization.deleteMany({ _id: { $in: createdSpecializationIds } });
  }
  if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
  await disconnectDatabase();
});

test('approved doctor can sign in through the frontend-compatible /signin route', async () => {
  const { data } = await createApprovedStaff('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const result = await staffSignInWithOtp({ ...data, role: 'doctor', rememberMe: true });

  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.authenticated, true);
  assert.equal(result.body.user.role, 'doctor');
  assert.equal(result.body.user.email, data.email);
  assert.equal(Object.hasOwn(result.body.user, 'passwordHash'), false);
  assert.equal(Object.hasOwn(result.body, 'token'), false);
  assert.match(result.cookie, /HttpOnly/i);
  assert.match(result.cookie, /SameSite=Lax/i);

  const cookiePair = result.cookie.split(';', 1)[0];
  const authenticated = await fetch(`${authBaseUrl}/doctor-only`, {
    headers: { Cookie: cookiePair },
  });
  assert.equal(authenticated.status, 200);
  assert.deepEqual(await authenticated.json(), {
    user: { id: result.body.user.id, role: 'doctor' },
  });
});

test('approved receptionist can sign in and restore their session', async () => {
  const { data } = await createApprovedStaff('receptionist');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const login = await staffSignInWithOtp({ ...data, role: 'receptionist' });
  assert.equal(login.status, 200);
  assert.equal(login.body.authenticated, true);
  assert.equal(login.body.user.role, 'receptionist');

  const session = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: login.cookie.split(';', 1)[0] },
  });
  assert.equal(session.status, 200);
  assert.deepEqual((await session.json()).user, login.body.user);
});

test('approved receptionist cannot access Admin-only endpoints', async () => {
  const { data } = await createApprovedStaff('receptionist');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const login = await staffSignInWithOtp({ ...data, role: 'receptionist' });
  assert.equal(login.status, 200);

  const forbidden = await fetch(`${authBaseUrl}/admin-only`, {
    headers: { Cookie: login.cookie.split(';', 1)[0] },
  });
  assert.equal(forbidden.status, 403);
  assert.equal((await forbidden.json()).code, 'ROLE_FORBIDDEN');
});

test('doctor session is cleared when approval is revoked and logout clears the cookie', async () => {
  const { data, user } = await createApprovedStaff();
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const login = await staffSignInWithOtp({ ...data, role: 'doctor' });
  const cookie = login.cookie.split(';', 1)[0];

  await User.updateOne({ _id: user.id }, { $set: { approvalStatus: 'rejected' } });
  const revokedSession = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: cookie },
  });
  assert.equal(revokedSession.status, 401);
  assert.equal((await revokedSession.json()).code, 'SESSION_INVALID');
  assert.match(revokedSession.headers.get('set-cookie'), /Expires=/i);

  const signout = await fetch(`${baseUrl}/api/auth/signout`, {
    method: 'POST',
    headers: { Cookie: cookie },
  });
  assert.equal(signout.status, 204);
  assert.match(signout.headers.get('set-cookie'), /Expires=/i);
});

test('incorrect password and unknown account return the same credential error', async () => {
  for (const role of ['doctor', 'receptionist']) {
    const { data } = await createApprovedStaff(role);
    const incorrect = await postLogin({
      role,
      email: data.email,
      password: 'NotTheRightPassword1!',
    });
    const unknown = await postLogin({
      role,
      email: `unknown-${randomBytes(8).toString('hex')}@example.com`,
      password: 'NotTheRightPassword1!',
    });

    assert.equal(incorrect.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(incorrect.body.code, 'INVALID_CREDENTIALS');
    assert.equal(unknown.body.code, 'INVALID_CREDENTIALS');
    assert.equal(incorrect.body.message, unknown.body.message);
    assert.equal(incorrect.cookie, null);
    assert.equal(unknown.cookie, null);
  }
});

test('pending Doctor and Receptionist accounts cannot sign in before approval', async () => {
  for (const role of ['doctor', 'receptionist']) {
    const { data } = await createRegisteredUser(role);
    process.env.DEV_TEST_STAFF_EMAIL = data.email;
    const challengeResult = await postLogin({ role, email: data.email, password: data.password });
    assert.equal(challengeResult.status, 403);
    assert.equal(challengeResult.body.code, 'ACCOUNT_PENDING_APPROVAL');
    assert.equal(challengeResult.cookie, null);
  }
});

test('rejected staff cannot sign in', async () => {
  for (const role of ['doctor', 'receptionist']) {
    const { data, user } = await createRegisteredUser(role);
    await User.updateOne(
      { _id: user.id },
      { $set: { approvalStatus: 'rejected' } },
    );
    const result = await postLogin({ role, email: data.email, password: data.password });

    assert.equal(result.status, 403);
    assert.equal(result.body.code, 'ACCOUNT_REJECTED');
    assert.equal(result.cookie, null);
  }
});

test('suspended staff cannot sign in', async () => {
  for (const role of ['doctor', 'receptionist']) {
    const { data, user } = await createRegisteredUser(role);
    await User.updateOne(
      { _id: user.id },
      { $set: { accountStatus: 'suspended' } },
    );
    const result = await postLogin({ role, email: data.email, password: data.password });

    assert.equal(result.status, 403);
    assert.equal(result.body.code, 'ACCOUNT_SUSPENDED');
    assert.equal(result.cookie, null);
  }
});

test('Admin authentication is separate, Admin-only, and password changes revoke the current session', async () => {
  const suffix = randomBytes(8).toString('hex');
  const password = `AdminPass1!${suffix}`;
  const admin = await User.create({
    fullName: 'DocCare Admin Integration',
    email: `doccare-admin-${suffix}@example.com`,
    mobile: uniqueMobile(),
    passwordHash: await bcrypt.hash(password, 4),
    role: 'admin',
    termsAcceptedAt: new Date(),
  });
  createdUserIds.push(admin.id);

  const loginResponse = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password }),
  });
  const login = await loginResponse.json();
  assert.equal(loginResponse.status, 200);
  assert.equal(login.authenticated, true);
  assert.equal(login.user.role, 'admin');
  assert.equal(Object.hasOwn(login.user, 'passwordHash'), false);
  const cookie = loginResponse.headers.get('set-cookie').split(';', 1)[0];

  const dashboard = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Cookie: cookie } });
  assert.equal(dashboard.status, 200);
  assert.equal((await dashboard.json()).success, true);

  const doctorRegistration = registrationData('doctor');
  // Create doctor directly (signup now requires OTP)
  const doctorUser = await User.create({
    fullName: doctorRegistration.fullName,
    email: doctorRegistration.email,
    mobile: doctorRegistration.mobile,
    passwordHash: await bcrypt.hash(doctorRegistration.password, 4),
    role: 'doctor',
    termsAcceptedAt: new Date(),
    approvalStatus: 'pending',
    registrationNumber: doctorRegistration.registrationNumber,
    specialization: doctorRegistration.specialization,
    qualifications: doctorRegistration.qualifications,
    experience: doctorRegistration.experience,
    hospitalName: doctorRegistration.hospital,
  });
  const doctorId = doctorUser.id;
  createdUserIds.push(doctorId);

  const pendingList = await fetch(`${baseUrl}/api/admin/doctors?approvalStatus=pending`, {
    headers: { Cookie: cookie },
  });
  assert.equal(pendingList.status, 200);
  const pendingBody = await pendingList.json();
  assert.equal(pendingBody.success, true);
  assert.ok(pendingBody.users.some(user => user._id === doctorId));

  const approval = await fetch(`${baseUrl}/api/admin/doctors/${doctorId}/approve`, {
    method: 'POST',
    headers: { Cookie: cookie },
  });
  assert.equal(approval.status, 200);
  assert.equal((await approval.json()).user.approvalStatus, 'approved');

  const approvedList = await fetch(`${baseUrl}/api/admin/doctors?approvalStatus=approved`, {
    headers: { Cookie: cookie },
  });
  assert.equal(approvedList.status, 200);
  const approvedBody = await approvedList.json();
  assert.ok(approvedBody.users.some(user => user._id === doctorId));

  const specializationName = `Admin Test ${suffix}`;
  const specializationResponse = await fetch(`${baseUrl}/api/admin/specializations`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: specializationName, description: 'Integration test catalog item.' }),
  });
  assert.equal(specializationResponse.status, 201);
  const specialization = (await specializationResponse.json()).item;
  createdSpecializationIds.push(specialization._id);

  const assignment = await fetch(`${baseUrl}/api/admin/doctors/${doctorId}/specialization`, {
    method: 'PUT',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ specializationId: specialization._id }),
  });
  assert.equal(assignment.status, 200);
  assert.equal((await assignment.json()).user.specialization, specializationName);

  const deactivation = await fetch(`${baseUrl}/api/admin/specializations/${specialization._id}/status`, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(deactivation.status, 200);
  const signupCatalog = await fetch(`${baseUrl}/api/catalog/specializations`);
  assert.ok(!(await signupCatalog.json()).items.some(item => item.name === specializationName));
  await AdminAuditLog.deleteMany({ targetId: specialization._id });
  await Specialization.deleteOne({ _id: specialization._id });
  createdSpecializationIds.splice(createdSpecializationIds.indexOf(specialization._id), 1);

  process.env.DEV_TEST_STAFF_EMAIL = doctorRegistration.email;
  const doctorLogin = await staffSignInWithOtp({ ...doctorRegistration, role: 'doctor' });
  const doctorCookie = doctorLogin.cookie.split(';', 1)[0];
  const suspension = await fetch(`${baseUrl}/api/admin/doctors/${doctorId}/suspend`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Temporary account review.' }),
  });
  assert.equal(suspension.status, 200);
  assert.equal((await suspension.json()).user.accountStatus, 'suspended');
  const revokedDoctorSession = await fetch(`${baseUrl}/api/doctors/dashboard`, {
    headers: { Cookie: doctorCookie },
  });
  assert.equal(revokedDoctorSession.status, 401);
  assert.equal((await revokedDoctorSession.json()).code, 'TOKEN_REVOKED');

  const reactivation = await fetch(`${baseUrl}/api/admin/doctors/${doctorId}/reactivate`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Review completed.' }),
  });
  assert.equal(reactivation.status, 200);
  assert.equal((await reactivation.json()).user.accountStatus, 'active');

  const audit = await fetch(`${baseUrl}/api/admin/audit-logs?targetType=user`, { headers: { Cookie: cookie } });
  assert.equal(audit.status, 200);
  assert.ok((await audit.json()).logs.some(log => log.action === 'doctor.approve' && log.targetId === doctorId));

  const patient = await createRegisteredUser('patient');
  const forbidden = await fetch(`${baseUrl}/api/admin/dashboard`, {
    headers: { Authorization: `Bearer ${signAccessToken(patient.user)}` },
  });
  assert.equal(forbidden.status, 403);
  assert.equal((await forbidden.json()).code, 'ROLE_FORBIDDEN');

  const publicAdminSignup = await postSignup({
    ...registrationData('patient'),
    role: 'admin',
  });
  assert.equal(publicAdminSignup.status, 400);

  const passwordUpdate = await fetch(`${baseUrl}/api/admin/password`, {
    method: 'PUT',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: password, newPassword: `Changed1!${suffix}` }),
  });
  assert.equal(passwordUpdate.status, 200);

  const revoked = await fetch(`${baseUrl}/api/admin/dashboard`, { headers: { Cookie: cookie } });
  assert.equal(revoked.status, 401);
  assert.equal((await revoked.json()).code, 'TOKEN_REVOKED');
});

test('session refresh reflects changed approval status', async () => {
  const { data, user } = await createApprovedStaff('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const login = await staffSignInWithOtp({ ...data, role: 'doctor' });
  assert.equal(login.status, 200);
  assert.equal(login.body.requiresApproval, false);
  assert.equal(login.body.user.approvalStatus, 'approved');

  const cookie = login.cookie.split(';', 1)[0];

  await User.updateOne(
    { _id: user.id },
    { $set: { approvalStatus: 'pending' } },
  );

  const pendingSession = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { Cookie: cookie },
  });
  assert.equal(pendingSession.status, 200);
  const pendingBody = await pendingSession.json();
  assert.equal(pendingBody.requiresApproval, true);
  assert.equal(pendingBody.user.approvalStatus, 'pending');
});

test('active patient credentials create a challenge but do not issue a JWT', async () => {
  const { data } = await createRegisteredUser('patient');

  for (const identifier of [data.email, data.mobile]) {
    const result = await postLogin({
      role: 'patient',
      identifier,
      password: data.password,
    });

    assert.equal(result.status, 200);
    assert.equal(result.body.success, true);
    assert.equal(result.body.authenticated, false);
    assert.equal(result.body.requiresOtp, true);
    assert.match(result.body.challengeId, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(result.body.widget.widgetId, process.env.MSG91_WIDGET_ID);
    assert.equal(result.body.widget.identifier, data.mobile);
    assert.equal(typeof result.body.widget.tokenAuth, 'string');
    assert.equal(result.body.token, undefined);
    assert.equal(result.cookie, null);
  }
});

test('duplicate patient login and OTP-send authorization create one challenge and send lease', async () => {
  const { data } = await createRegisteredUser('patient');
  const loginAttemptKey = 'B'.repeat(43);
  const payload = { role: 'patient', identifier: data.email, password: data.password };
  const headers = { 'X-DocCare-Login-Attempt': loginAttemptKey };

  const [first, duplicate] = await Promise.all([
    postLogin(payload, 'signin', headers),
    postLogin(payload, 'signin', headers),
  ]);
  assert.equal(first.status, 200);
  assert.equal(duplicate.status, 200);
  assert.equal(first.body.challengeId, duplicate.body.challengeId);
  assert.match(first.body.challengeId, /^[A-Za-z0-9_-]{43}$/);

  const firstSend = await postOtp({
    challengeId: first.body.challengeId,
    purpose: 'login',
  }, 'authorize-login-otp-send');
  const duplicateSend = await postOtp({
    challengeId: first.body.challengeId,
    purpose: 'login',
  }, 'authorize-login-otp-send');
  assert.equal(firstSend.status, 200);
  assert.equal(firstSend.body.sendAuthorized, true);
  assert.equal(duplicateSend.status, 200);
  assert.equal(duplicateSend.body.sendAuthorized, false);

  const challenges = await PatientOtpChallenge.countDocuments({
    loginAttemptKeyHash: hashLoginAttemptKey(loginAttemptKey),
    purpose: 'login',
  });
  assert.equal(challenges, 1);
});

test('development test OTP works only for the designated patient account', async () => {
  const previousEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.DEV_TEST_OTP_ENABLED,
    patientEmail: process.env.DEV_TEST_PATIENT_EMAIL,
  };
  process.env.NODE_ENV = 'development';
  process.env.DEV_TEST_OTP_ENABLED = 'true';

  try {
    const designated = await createRegisteredUser('patient');
    process.env.DEV_TEST_PATIENT_EMAIL = designated.data.email;
    const ordinary = await createRegisteredUser('patient');

    const ordinaryLogin = await postLogin({
      role: 'patient',
      identifier: ordinary.data.email,
      password: ordinary.data.password,
    }, 'signin');
    assert.equal(ordinaryLogin.status, 200);
    assert.equal(ordinaryLogin.body.otpMode, 'msg91');
    assert.equal(typeof ordinaryLogin.body.widget, 'object');
    const ordinaryVerification = await postOtp({
      challengeId: ordinaryLogin.body.challengeId,
      testOtp: '1234',
    });
    assert.equal(ordinaryVerification.status, 400);
    assert.equal(ordinaryVerification.body.code, 'OTP_REQUEST_INVALID');

    const testLogin = await postLogin({
      role: 'patient',
      identifier: designated.data.email,
      password: designated.data.password,
    }, 'signin');
    assert.equal(testLogin.status, 200);
    assert.equal(testLogin.body.otpMode, 'development-test');
    assert.equal(testLogin.body.widget, undefined);
    assert.doesNotMatch(JSON.stringify(testLogin.body), /1234/);

    const verified = await postOtp({
      challengeId: testLogin.body.challengeId,
      testOtp: '1234',
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.authenticated, true);
    assert.equal(verified.body.user.id, designated.user.id);
    assert.match(verified.cookie, /HttpOnly/i);
  } finally {
    if (previousEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment.nodeEnv;
    if (previousEnvironment.enabled === undefined) delete process.env.DEV_TEST_OTP_ENABLED;
    else process.env.DEV_TEST_OTP_ENABLED = previousEnvironment.enabled;
    if (previousEnvironment.patientEmail === undefined) delete process.env.DEV_TEST_PATIENT_EMAIL;
    else process.env.DEV_TEST_PATIENT_EMAIL = previousEnvironment.patientEmail;
  }
});

test('production rejects a development test OTP challenge even when the flag is enabled', async () => {
  const previousEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.DEV_TEST_OTP_ENABLED,
    patientEmail: process.env.DEV_TEST_PATIENT_EMAIL,
  };
  process.env.NODE_ENV = 'development';
  process.env.DEV_TEST_OTP_ENABLED = 'true';

  try {
    const designated = await createRegisteredUser('patient');
    process.env.DEV_TEST_PATIENT_EMAIL = designated.data.email;
    const login = await postLogin({
      role: 'patient',
      identifier: designated.data.email,
      password: designated.data.password,
    }, 'signin');
    assert.equal(login.body.otpMode, 'development-test');

    process.env.NODE_ENV = 'production';
    const result = await postOtp({
      challengeId: login.body.challengeId,
      testOtp: '1234',
    });
    assert.equal(result.status, 403);
    assert.equal(result.body.code, 'DEV_OTP_DISABLED');
    assert.equal(result.cookie, null);
  } finally {
    if (previousEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment.nodeEnv;
    if (previousEnvironment.enabled === undefined) delete process.env.DEV_TEST_OTP_ENABLED;
    else process.env.DEV_TEST_OTP_ENABLED = previousEnvironment.enabled;
    if (previousEnvironment.patientEmail === undefined) delete process.env.DEV_TEST_PATIENT_EMAIL;
    else process.env.DEV_TEST_PATIENT_EMAIL = previousEnvironment.patientEmail;
  }
});

test('a consumed patient challenge cannot be replayed and does not issue a JWT', async () => {
  const { data, user } = await createRegisteredUser('patient');
  const login = await postLogin({
    role: 'patient',
    identifier: data.mobile,
    password: data.password,
  }, 'signin');
  assert.equal(login.status, 200);

  await PatientOtpChallenge.updateOne(
    { challengeHash: hashPatientOtpChallenge(login.body.challengeId) },
    { $set: { status: 'used', consumedAt: new Date() } },
  );
  const result = await postOtp({
    challengeId: login.body.challengeId,
    accessToken: 'provider-token-that-must-not-be-checked-after-consumption',
  });

  assert.equal(result.status, 409);
  assert.equal(result.body.code, 'OTP_ALREADY_USED');
  assert.equal(result.cookie, null);
  assert.equal(result.body.user, undefined);
  assert.equal(user.role, 'patient');
});

test('patient OTP verification stops after the server-side attempt limit', async () => {
  const { data } = await createRegisteredUser('patient');
  const login = await postLogin({
    role: 'patient',
    identifier: data.mobile,
    password: data.password,
  }, 'signin');
  const challengeHash = hashPatientOtpChallenge(login.body.challengeId);
  await PatientOtpChallenge.updateOne(
    { challengeHash },
    { $set: { verificationAttempts: 5 } },
  );

  const result = await postOtp({
    challengeId: login.body.challengeId,
    accessToken: 'provider-token-that-must-not-be-checked-after-limit',
  });
  assert.equal(result.status, 429);
  assert.equal(result.body.code, 'OTP_ATTEMPTS_EXCEEDED');
  assert.equal(result.cookie, null);
});

test('verified mobile matching normalizes formatting but rejects another patient number', () => {
  assert.equal(doesVerifiedMobileMatch('+1 (555) 123-4567', '15551234567'), true);
  assert.equal(doesVerifiedMobileMatch('+15551234567', '+15557654321'), false);
  assert.equal(doesVerifiedMobileMatch('not-a-phone-number', '+15551234567'), false);
});

test('patient OTP endpoints validate requests before provider verification', async () => {
  for (const testOtp of ['123', '12345', '12a4']) {
    const invalidTestOtp = await postOtp({
      challengeId: 'A'.repeat(43),
      testOtp,
    });
    assert.equal(invalidTestOtp.status, 400);
    assert.equal(invalidTestOtp.body.code, 'OTP_REQUEST_INVALID');
    assert.equal(invalidTestOtp.cookie, null);
  }

  const fourDigitTestOtp = await postOtp({
    challengeId: 'A'.repeat(43),
    testOtp: '1234',
  });
  assert.equal(fourDigitTestOtp.status, 410);
  assert.equal(fourDigitTestOtp.body.code, 'OTP_EXPIRED');

  const invalidVerification = await postOtp({
    challengeId: 'invalid',
    accessToken: '',
  });
  assert.equal(invalidVerification.status, 400);
  assert.equal(invalidVerification.body.code, 'OTP_REQUEST_INVALID');
  assert.equal(invalidVerification.cookie, null);

  const invalidResend = await postOtp({ challengeId: 'invalid' }, 'resend-otp');
  assert.equal(invalidResend.status, 400);
  assert.equal(invalidResend.body.code, 'OTP_REQUEST_INVALID');
});

test('patient OTP resend enforces the server-side cooldown', async () => {
  const { data } = await createRegisteredUser('patient');
  const login = await postLogin({
    role: 'patient',
    identifier: data.mobile,
    password: data.password,
  }, 'signin');
  await PatientOtpChallenge.updateOne(
    { challengeHash: hashPatientOtpChallenge(login.body.challengeId) },
    { $set: { lastResentAt: new Date() } },
  );
  const resend = await postOtp({ challengeId: login.body.challengeId }, 'resend-otp');

  assert.equal(resend.status, 429);
  assert.equal(resend.body.code, 'OTP_RESEND_COOLDOWN');
});

test('JWT middleware verifies valid tokens and attaches only safe identity fields', async () => {
  const { user } = await createApprovedStaff();
  const token = signAccessToken(user);
  const response = await fetch(`${authBaseUrl}/doctor-only`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    user: { id: user.id, role: 'doctor' },
  });
});

test('JWT middleware rejects missing and invalid tokens with distinct errors', async () => {
  const missing = await fetch(`${authBaseUrl}/any-authenticated-user`);
  assert.equal(missing.status, 401);
  assert.equal((await missing.json()).code, 'TOKEN_MISSING');

  const invalidToken = jwt.sign(
    { role: 'doctor' },
    'a-different-test-secret-not-the-configured-secret',
    { subject: '65f0123456789abcdef01234', issuer: 'doccare-api', expiresIn: '1m' },
  );
  const invalid = await fetch(`${authBaseUrl}/any-authenticated-user`, {
    headers: { Authorization: `Bearer ${invalidToken}` },
  });
  assert.equal(invalid.status, 401);
  assert.equal((await invalid.json()).code, 'TOKEN_INVALID');
});

test('JWT middleware rejects expired tokens', async () => {
  const token = jwt.sign(
    { role: 'doctor' },
    TEST_JWT_SECRET,
    { subject: '65f0123456789abcdef01234', issuer: 'doccare-api', expiresIn: '-1s' },
  );
  const response = await fetch(`${authBaseUrl}/any-authenticated-user`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  assert.equal(response.status, 401);
  assert.equal((await response.json()).code, 'TOKEN_EXPIRED');
});

test('role authorization denies authenticated users with a different role', async () => {
  const { user } = await createRegisteredUser('patient');
  const token = signAccessToken(user);
  const response = await fetch(`${authBaseUrl}/doctor-only`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'ROLE_FORBIDDEN');
});
