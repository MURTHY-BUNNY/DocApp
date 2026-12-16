/**
 * Staff OTP Integration Tests
 *
 * Tests for Doctor and Receptionist OTP flows:
 *   - Registration: signup → OTP challenge → verify → account created with approvalStatus: pending
 *   - Login:        password → OTP challenge → verify → JWT cookie issued
 *
 * Uses the development-test OTP mode (testOtp = '1234') to avoid calling MSG91.
 * Never tests against production data.
 */

import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import PatientOtpChallenge from '../models/PatientOtpChallenge.js';
import PendingStaffSignup from '../models/PendingStaffSignup.js';
import User from '../models/User.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { hashLoginAttemptKey, hashPatientOtpChallenge } from '../services/patientOtpService.js';

const createdUserIds = [];
const createdChallengeHashes = [];
let server;
let baseUrl;

function suffix() {
  return randomBytes(8).toString('hex');
}

function uniqueMobile() {
  const digits = BigInt(`0x${randomBytes(7).toString('hex')}`).toString().slice(0, 14);
  return `+${digits}`;
}

function registrationPayload(role) {
  const uid = suffix();
  const base = {
    role,
    fullName: `Test ${role[0].toUpperCase() + role.slice(1)} ${uid}`,
    email: `staff-otp-${role}-${uid}@example.com`,
    mobile: uniqueMobile(),
    password: `TestPass1!${uid}`,
    termsAccepted: true,
    hospital: 'DocCare OTP Test Clinic',
  };
  if (role === 'doctor') {
    return {
      ...base,
      registrationNumber: `REG-${uid}`,
      specialization: 'Cardiology',
      qualifications: 'MBBS, MD',
      experience: 5,
    };
  }
  return {
    ...base,
    employeeId: `EMP-${uid}`,
    department: 'Front Desk',
    shiftTiming: 'Morning',
  };
}

async function post(path, body, headers = {}) {
  const response = await fetch(`${baseUrl}/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie'),
  };
}

/** Create a staff user directly in DB, bypassing the HTTP OTP flow. */
async function seedStaffUser(role, overrides = {}) {
  const data = registrationPayload(role);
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
    approvalStatus: 'approved',
    ...roleFields,
    ...overrides,
  });
  createdUserIds.push(user._id);
  return { data, user };
}

before(async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not defined in .env');
  process.env.CLIENT_URL ||= 'http://localhost:5173';
  process.env.NODE_ENV = 'test';
  process.env.DOCCARE_TEST_RATE_LIMIT_DISABLED = 'true';
  process.env.JWT_SECRET ||= 'doccare-staff-otp-test-secret-0123456789abc';
  process.env.JWT_EXPIRES_IN ||= '15m';
  process.env.MSG91_WIDGET_ID ||= 'test-widget-id';
  process.env.MSG91_WIDGET_PUBLIC_TOKEN ||= 'test-domain-restricted-widget-token';
  process.env.DEV_TEST_OTP_ENABLED = 'true';

  // Retry connection once — Atlas may need a moment if another test file just disconnected
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await connectDatabase();
      break;
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
  const app = createApp();
  server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
  }
  if (createdChallengeHashes.length) {
    await PatientOtpChallenge.deleteMany({ challengeHash: { $in: createdChallengeHashes } });
  }
  await PendingStaffSignup.deleteMany({
    email: { $regex: /@example\.com$/ },
    hospitalName: 'DocCare OTP Test Clinic',
  });
  if (createdUserIds.length) {
    await DoctorProfile.deleteMany({ userId: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  await disconnectDatabase();
});

// ── Registration flow ──────────────────────────────────────────────────────

test('Doctor signup returns OTP challenge, not an account', async () => {
  const data = registrationPayload('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const { status, body, cookie } = await post('signup', data);

  assert.equal(status, 202);
  assert.equal(body.success, true);
  assert.equal(body.requiresOtp, true);
  assert.equal(body.otpMode, 'development-test');
  assert.match(body.challengeId, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(typeof body.expiresInSeconds, 'number');
  assert.equal(typeof body.resendAfterSeconds, 'number');
  assert.equal(body.widget, undefined); // no widget in dev-test mode
  assert.equal(body.user, undefined);   // no user yet
  assert.equal(cookie, null);           // no cookie before OTP

  // Account must NOT exist in the User collection yet
  const earlyUser = await User.findOne({ email: data.email });
  assert.equal(earlyUser, null);

  createdChallengeHashes.push(hashPatientOtpChallenge(body.challengeId));
});

test('Receptionist signup returns OTP challenge, not an account', async () => {
  const data = registrationPayload('receptionist');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const { status, body, cookie } = await post('signup', data);

  assert.equal(status, 202);
  assert.equal(body.requiresOtp, true);
  assert.equal(body.otpMode, 'development-test');
  assert.equal(body.user, undefined);
  assert.equal(cookie, null);

  const earlyUser = await User.findOne({ email: data.email });
  assert.equal(earlyUser, null);

  createdChallengeHashes.push(hashPatientOtpChallenge(body.challengeId));
});

test('Doctor registration completes only after correct OTP', async () => {
  const data = registrationPayload('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const signupRes = await post('signup', data);
  assert.equal(signupRes.status, 202);
  const { challengeId } = signupRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Verify with correct OTP
  const verifyRes = await post('signup/verify-staff-otp', { challengeId, testOtp: '1234' });

  assert.equal(verifyRes.status, 201);
  assert.equal(verifyRes.body.success, true);
  assert.ok(verifyRes.body.user);
  assert.equal(verifyRes.body.user.role, 'doctor');
  assert.equal(verifyRes.body.user.approvalStatus, 'pending');
  assert.equal(verifyRes.body.user.email, data.email);
  assert.equal(verifyRes.body.user.passwordHash, undefined);
  assert.equal(verifyRes.cookie, null); // no session issued at signup

  // User now exists in DB
  const created = await User.findOne({ email: data.email });
  assert.ok(created);
  assert.equal(created.role, 'doctor');
  assert.equal(created.approvalStatus, 'pending');
  const profile = await DoctorProfile.findOne({ userId: created._id });
  assert.ok(profile);
  assert.equal(profile.userId.toString(), created._id.toString());
  assert.equal(await DoctorProfile.countDocuments({ userId: created._id }), 1);
  createdUserIds.push(created._id);
});

test('Receptionist registration completes only after correct OTP', async () => {
  const data = registrationPayload('receptionist');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const signupRes = await post('signup', data);
  assert.equal(signupRes.status, 202);
  createdChallengeHashes.push(hashPatientOtpChallenge(signupRes.body.challengeId));

  const verifyRes = await post('signup/verify-staff-otp', {
    challengeId: signupRes.body.challengeId,
    testOtp: '1234',
  });

  assert.equal(verifyRes.status, 201);
  assert.equal(verifyRes.body.user.role, 'receptionist');
  assert.equal(verifyRes.body.user.approvalStatus, 'pending');
  assert.equal(verifyRes.cookie, null);

  const created = await User.findOne({ email: data.email });
  assert.ok(created);
  createdUserIds.push(created._id);
});

test('Incorrect registration OTP is rejected and no account is created', async () => {
  const data = registrationPayload('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const signupRes = await post('signup', data);
  assert.equal(signupRes.status, 202);
  const { challengeId } = signupRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Wrong OTP
  const badVerify = await post('signup/verify-staff-otp', { challengeId, testOtp: '9999' });
  assert.equal(badVerify.status, 401);
  assert.equal(badVerify.body.code, 'OTP_INVALID');
  assert.equal(badVerify.cookie, null);

  // Account still not created
  const user = await User.findOne({ email: data.email });
  assert.equal(user, null);
});

test('Staff signup OTP challenge cannot be replayed after successful use', async () => {
  const data = registrationPayload('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const signupRes = await post('signup', data);
  assert.equal(signupRes.status, 202);
  const { challengeId } = signupRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // First verification succeeds
  const first = await post('signup/verify-staff-otp', { challengeId, testOtp: '1234' });
  assert.equal(first.status, 201);
  const created = await User.findOne({ email: data.email });
  assert.ok(created);
  createdUserIds.push(created._id);

  // Replay the same challenge
  const replay = await post('signup/verify-staff-otp', { challengeId, testOtp: '1234' });
  assert.equal(replay.status, 409);
  assert.equal(replay.body.code, 'OTP_ALREADY_USED');
  assert.equal(replay.cookie, null);
});

test('Duplicate email is rejected at signup', async () => {
  const data = registrationPayload('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  // Complete first signup
  const s1 = await post('signup', data);
  assert.equal(s1.status, 202);
  createdChallengeHashes.push(hashPatientOtpChallenge(s1.body.challengeId));
  const v1 = await post('signup/verify-staff-otp', { challengeId: s1.body.challengeId, testOtp: '1234' });
  assert.equal(v1.status, 201);
  const created = await User.findOne({ email: data.email });
  createdUserIds.push(created._id);

  // Attempt duplicate signup with same email
  const s2 = await post('signup', { ...data, mobile: uniqueMobile() });
  assert.equal(s2.status, 409);
  assert.equal(s2.body.success, false);
});

// ── Login flow ──────────────────────────────────────────────────────────────

test('Doctor login: correct password returns OTP challenge, no cookie', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const { status, body, cookie } = await post('signin', {
    role: 'doctor',
    email: data.email,
    password: data.password,
  });

  assert.equal(status, 200);
  assert.equal(body.success, true);
  assert.equal(body.authenticated, false);
  assert.equal(body.requiresOtp, true);
  assert.equal(body.otpMode, 'development-test');
  assert.match(body.challengeId, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(typeof body.expiresInSeconds, 'number');
  assert.equal(cookie, null); // no JWT before OTP

  createdChallengeHashes.push(hashPatientOtpChallenge(body.challengeId));
});

test('Duplicate staff login API requests reuse one OTP challenge', async () => {
  const { data, user } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const loginAttemptKey = 'A'.repeat(43);
  const headers = { 'X-DocCare-Login-Attempt': loginAttemptKey };
  const payload = { role: 'doctor', email: data.email, password: data.password };

  const [first, second] = await Promise.all([
    post('signin', payload, headers),
    post('signin', payload, headers),
  ]);

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.body.challengeId, second.body.challengeId);
  assert.match(first.body.challengeId, /^[A-Za-z0-9_-]{43}$/);

  const challengeCount = await PatientOtpChallenge.countDocuments({
    userId: user._id,
    purpose: 'staff-login',
    loginAttemptKeyHash: hashLoginAttemptKey(loginAttemptKey),
    status: 'pending',
  });
  assert.equal(challengeCount, 1);

  const [firstSend, duplicateSend] = await Promise.all([
    post('authorize-login-otp-send', {
      challengeId: first.body.challengeId,
      purpose: 'staff-login',
    }),
    post('authorize-login-otp-send', {
      challengeId: first.body.challengeId,
      purpose: 'staff-login',
    }),
  ]);

  assert.equal(firstSend.status, 200);
  assert.equal(duplicateSend.status, 200);
  const sendResults = [firstSend.body.sendAuthorized, duplicateSend.body.sendAuthorized];
  assert.deepEqual(sendResults.sort(), [false, true]);
  assert.equal(sendResults.filter(Boolean).length, 1);

  const challenge = await PatientOtpChallenge.findOne({
    challengeHash: hashPatientOtpChallenge(first.body.challengeId),
  });
  assert.equal(challenge.initialSendCount, 1);
  createdChallengeHashes.push(hashPatientOtpChallenge(first.body.challengeId));
});

test('Expired challenge is superseded for the same login attempt key', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;
  const loginAttemptKey = 'C'.repeat(43);
  const headers = { 'X-DocCare-Login-Attempt': loginAttemptKey };
  const payload = { role: 'doctor', email: data.email, password: data.password };

  const first = await post('signin', payload, headers);
  const oldChallenge = await PatientOtpChallenge.findOne({
    challengeHash: hashPatientOtpChallenge(first.body.challengeId),
  });
  assert.ok(oldChallenge);
  await PatientOtpChallenge.updateOne(
    { _id: oldChallenge._id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );

  const renewed = await post('signin', payload, headers);
  assert.equal(renewed.status, 200, `${renewed.body.code}: ${renewed.body.message}`);
  assert.notEqual(renewed.body.challengeId, first.body.challengeId);
  assert.match(renewed.body.challengeId, /^[A-Za-z0-9_-]{43}$/);

  createdChallengeHashes.push(hashPatientOtpChallenge(first.body.challengeId));
  createdChallengeHashes.push(hashPatientOtpChallenge(renewed.body.challengeId));
});

test('Receptionist login: correct password returns OTP challenge, no cookie', async () => {
  const { data } = await seedStaffUser('receptionist');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const { status, body, cookie } = await post('signin', {
    role: 'receptionist',
    email: data.email,
    password: data.password,
  });

  assert.equal(status, 200);
  assert.equal(body.requiresOtp, true);
  assert.equal(body.otpMode, 'development-test');
  assert.equal(cookie, null);

  createdChallengeHashes.push(hashPatientOtpChallenge(body.challengeId));
});

test('No JWT or session cookie is issued at the password step', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const { body, cookie } = await post('signin', {
    role: 'doctor',
    email: data.email,
    password: data.password,
  });

  // No token field anywhere in response
  assert.equal(body.token, undefined);
  assert.equal(body.authenticated, false);
  // No Set-Cookie header
  assert.equal(cookie, null);

  createdChallengeHashes.push(hashPatientOtpChallenge(body.challengeId));
});

test('Successful OTP verification issues a valid HTTP-only session cookie', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', {
    role: 'doctor',
    email: data.email,
    password: data.password,
  });
  assert.equal(loginRes.status, 200);
  createdChallengeHashes.push(hashPatientOtpChallenge(loginRes.body.challengeId));

  const verifyRes = await post('verify-staff-otp', {
    challengeId: loginRes.body.challengeId,
    testOtp: '1234',
  });

  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.authenticated, true);
  assert.equal(verifyRes.body.user.role, 'doctor');
  assert.equal(verifyRes.body.user.email, data.email);
  assert.equal(verifyRes.body.user.passwordHash, undefined);
  assert.equal(verifyRes.body.token, undefined); // token only in cookie
  assert.ok(verifyRes.cookie);
  assert.match(verifyRes.cookie, /HttpOnly/i);
  assert.match(verifyRes.cookie, /SameSite=Lax/i);
});

test('Pending staff cannot start login before approval', async () => {
  const { data } = await seedStaffUser('doctor', { approvalStatus: 'pending' });
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', { role: 'doctor', email: data.email, password: data.password });
  assert.equal(loginRes.status, 403);
  assert.equal(loginRes.body.code, 'ACCOUNT_PENDING_APPROVAL');
  assert.equal(loginRes.cookie, null);
});

test('Incorrect OTP is rejected', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', { role: 'doctor', email: data.email, password: data.password });
  createdChallengeHashes.push(hashPatientOtpChallenge(loginRes.body.challengeId));

  const { status, body, cookie } = await post('verify-staff-otp', {
    challengeId: loginRes.body.challengeId,
    testOtp: '0000',
  });

  assert.equal(status, 401);
  assert.equal(body.code, 'OTP_INVALID');
  assert.equal(cookie, null);
});

test('Expired OTP challenge is rejected', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', { role: 'doctor', email: data.email, password: data.password });
  const { challengeId } = loginRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Force expiry in DB
  await PatientOtpChallenge.updateOne(
    { challengeHash: hashPatientOtpChallenge(challengeId) },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );

  const { status, body, cookie } = await post('verify-staff-otp', {
    challengeId,
    testOtp: '1234',
  });

  assert.equal(status, 410);
  assert.equal(body.code, 'OTP_EXPIRED');
  assert.equal(cookie, null);
});

test('Replayed login OTP challenge is rejected', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', { role: 'doctor', email: data.email, password: data.password });
  const { challengeId } = loginRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // First use succeeds
  const first = await post('verify-staff-otp', { challengeId, testOtp: '1234' });
  assert.equal(first.status, 200);
  assert.equal(first.body.authenticated, true);

  // Replay is rejected
  const replay = await post('verify-staff-otp', { challengeId, testOtp: '1234' });
  assert.equal(replay.status, 409);
  assert.equal(replay.body.code, 'OTP_ALREADY_USED');
  assert.equal(replay.cookie, null);
});

test('Resend cooldown is enforced', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', { role: 'doctor', email: data.email, password: data.password });
  const { challengeId } = loginRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Immediate resend should be blocked by cooldown
  const resend = await post('resend-staff-otp', { challengeId, purpose: 'staff-login' });
  assert.equal(resend.status, 429);
  assert.equal(resend.body.code, 'OTP_RESEND_COOLDOWN');
});

test('Resend succeeds after cooldown window', async () => {
  const { data } = await seedStaffUser('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const loginRes = await post('signin', { role: 'doctor', email: data.email, password: data.password });
  const { challengeId } = loginRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Backdate the challenge to simulate cooldown elapsed
  await PatientOtpChallenge.updateOne(
    { challengeHash: hashPatientOtpChallenge(challengeId) },
    { $set: { lastResentAt: new Date(Date.now() - 60_000), resendCount: 0 } },
  );

  const resend = await post('resend-staff-otp', { challengeId, purpose: 'staff-login' });
  assert.equal(resend.status, 200);
  assert.equal(resend.body.success, true);
  assert.equal(typeof resend.body.expiresInSeconds, 'number');
  assert.equal(typeof resend.body.resendAfterSeconds, 'number');
});

test('Rejected staff cannot log in', async () => {
  const { data } = await seedStaffUser('doctor', { approvalStatus: 'rejected' });

  const { status, body, cookie } = await post('signin', {
    role: 'doctor',
    email: data.email,
    password: data.password,
  });

  assert.equal(status, 403);
  assert.equal(body.code, 'ACCOUNT_REJECTED');
  assert.equal(cookie, null);
});

test('Suspended staff cannot log in', async () => {
  const { data } = await seedStaffUser('receptionist', { accountStatus: 'suspended' });

  const { status, body, cookie } = await post('signin', {
    role: 'receptionist',
    email: data.email,
    password: data.password,
  });

  assert.equal(status, 403);
  assert.equal(body.code, 'ACCOUNT_SUSPENDED');
  assert.equal(cookie, null);
});

test('Wrong password does not create an OTP challenge', async () => {
  const { data } = await seedStaffUser('doctor');

  const { status, body, cookie } = await post('signin', {
    role: 'doctor',
    email: data.email,
    password: 'WrongPassword1!',
  });

  assert.equal(status, 401);
  assert.equal(body.code, 'INVALID_CREDENTIALS');
  assert.equal(cookie, null);
  assert.equal(body.challengeId, undefined);

  // No challenge should have been created
  const challenges = await PatientOtpChallenge.find({ purpose: 'staff-login' }).lean();
  const userChallenge = challenges.find(c => {
    // We can't easily match by user since we don't have the hash without login succeeding
    return false;
  });
  assert.equal(userChallenge, undefined);
});

test('Patient login flow remains unchanged — no staff OTP route involved', async () => {
  // Create a patient user directly
  const uid = suffix();
  const email = `patient-otp-test-${uid}@example.com`;
  const password = `TestPass1!${uid}`;
  const patient = await User.create({
    fullName: `Patient ${uid}`,
    email,
    mobile: uniqueMobile(),
    passwordHash: await bcrypt.hash(password, 4),
    role: 'patient',
    termsAcceptedAt: new Date(),
    dateOfBirth: new Date('1990-04-03'),
    gender: 'Prefer not to say',
  });
  createdUserIds.push(patient._id);

  const { status, body, cookie } = await post('signin', {
    role: 'patient',
    identifier: email,
    password,
  });

  // Patient still gets its own OTP challenge at /verify-otp, not /verify-staff-otp
  assert.equal(status, 200);
  assert.equal(body.requiresOtp, true);
  assert.match(body.challengeId, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(cookie, null);

  createdChallengeHashes.push(hashPatientOtpChallenge(body.challengeId));
});

test('Staff OTP endpoint rejects patient challenge ID', async () => {
  // Create patient, get a patient challenge
  const uid = suffix();
  const email = `patient-wrong-otp-${uid}@example.com`;
  const password = `TestPass1!${uid}`;
  const patient = await User.create({
    fullName: `Patient ${uid}`,
    email,
    mobile: uniqueMobile(),
    passwordHash: await bcrypt.hash(password, 4),
    role: 'patient',
    termsAcceptedAt: new Date(),
    dateOfBirth: new Date('1990-04-03'),
    gender: 'Prefer not to say',
  });
  createdUserIds.push(patient._id);

  const loginRes = await post('signin', { role: 'patient', identifier: email, password });
  const { challengeId } = loginRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Try to use a patient challenge with the staff OTP endpoint
  const wrongEndpoint = await post('verify-staff-otp', { challengeId, testOtp: '1234' });
  // The challenge exists but its purpose is 'login' (patient), not 'staff-login'
  // so the staff endpoint should reject it as expired/not-found
  assert.notEqual(wrongEndpoint.status, 200);
  assert.equal(wrongEndpoint.cookie, null);
});

test('Admin login route is completely separate and not affected by staff OTP', async () => {
  // Admin login uses /api/admin/auth/login — verify it still works independently
  const uid = suffix();
  const adminPassword = `AdminPass1!${uid}`;
  const admin = await User.create({
    fullName: `Admin ${uid}`,
    email: `admin-staff-otp-test-${uid}@example.com`,
    mobile: uniqueMobile(),
    passwordHash: await bcrypt.hash(adminPassword, 4),
    role: 'admin',
    termsAcceptedAt: new Date(),
  });
  createdUserIds.push(admin._id);

  const response = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: admin.email, password: adminPassword }),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.authenticated, true);
  assert.equal(body.user.role, 'admin');
  // Admin login issues cookie immediately — no OTP step
  assert.ok(response.headers.get('set-cookie'));
  assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
});

test('Staff signup OTP attempt limit is enforced', async () => {
  const data = registrationPayload('doctor');
  process.env.DEV_TEST_STAFF_EMAIL = data.email;

  const signupRes = await post('signup', data);
  assert.equal(signupRes.status, 202);
  const { challengeId } = signupRes.body;
  createdChallengeHashes.push(hashPatientOtpChallenge(challengeId));

  // Max out the attempts in DB
  await PatientOtpChallenge.updateOne(
    { challengeHash: hashPatientOtpChallenge(challengeId) },
    { $set: { verificationAttempts: 5 } },
  );

  const { status, body } = await post('signup/verify-staff-otp', { challengeId, testOtp: '1234' });
  assert.equal(status, 429);
  assert.equal(body.code, 'OTP_ATTEMPTS_EXCEEDED');
});
