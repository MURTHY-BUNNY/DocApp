import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import PendingPatientSignup from '../models/PendingPatientSignup.js';
import PatientOtpChallenge from '../models/PatientOtpChallenge.js';
import User from '../models/User.js';
import { hashPatientOtpChallenge } from '../services/patientOtpService.js';

const createdUserIds = [];
const createdChallengeHashes = [];
const createdPendingSignupIds = [];
const previousEnvironment = {
  nodeEnv: process.env.NODE_ENV,
  msg91AuthKey: process.env.MSG91_AUTH_KEY,
};
let server;
let baseUrl;

function uniqueMobile() {
  const digits = BigInt(`0x${randomBytes(7).toString('hex')}`).toString().slice(0, 14);
  return `+${digits}`;
}

function registrationData(role) {
  const suffix = randomBytes(8).toString('hex');
  return {
    role,
    fullName: `DocCare Test ${role}`,
    email: `doccare-test-${role}-${suffix}@example.com`,
    mobile: uniqueMobile(),
    password: `TestPass1!${suffix}`,
    termsAccepted: true,
    ...(role === 'doctor' ? {
      registrationNumber: `TEST-REG-${suffix}`,
      specialization: 'Cardiology',
      qualifications: 'MBBS, MD',
      experience: 8,
      hospital: 'DocCare Integration Test Clinic',
    } : {}),
    ...(role === 'receptionist' ? {
      employeeId: `TEST-EMP-${suffix}`,
      department: 'Front Desk',
      hospital: 'DocCare Integration Test Clinic',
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

async function postSignupOtp(data, action = 'verify-otp') {
  const response = await fetch(`${baseUrl}/api/auth/signup/${action}`, {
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

async function withMockedMsg91(expectedMobile, callback) {
  const originalPost = axios.post;
  axios.post = async (_url, data) => (data['access-token'] === 'valid-test-provider-token'
    ? { status: 200, data: { type: 'success', message: expectedMobile } }
    : { status: 401, data: { code: 701, type: 'error', message: 'invalid access-token' } });
  try {
    return await callback();
  } finally {
    axios.post = originalPost;
  }
}

async function startPatientSignup(data) {
  const result = await postSignup(data);
  assert.equal(result.status, 202);
  assert.equal(result.body.success, true);
  assert.equal(result.body.requiresOtp, true);
  assert.equal(result.body.otpMode, 'msg91');
  assert.equal(typeof result.body.widget, 'object');
  assert.equal(result.body.testOtp, undefined);
  createdChallengeHashes.push(hashPatientOtpChallenge(result.body.challengeId));
  const challenge = await PatientOtpChallenge.findOne({
    challengeHash: hashPatientOtpChallenge(result.body.challengeId),
  });
  assert.ok(challenge);
  createdPendingSignupIds.push(challenge.pendingSignupId);
  return { ...result, challenge };
}

async function completePatientSignup(data) {
  return withMockedMsg91(data.mobile, async () => {
    const started = await startPatientSignup(data);
    const verified = await postSignupOtp({
      challengeId: started.body.challengeId,
      accessToken: 'valid-test-provider-token',
    });
    assert.equal(verified.status, 201);
    createdUserIds.push(verified.body.user.id);
    return verified;
  });
}

async function assertStoredPasswordIsHashed(userId, plainPassword, responseBody) {
  const storedUser = await User.findById(userId).select('+passwordHash');
  assert.ok(storedUser);
  assert.notEqual(storedUser.passwordHash, plainPassword);
  assert.equal(await bcrypt.compare(plainPassword, storedUser.passwordHash), true);
  assert.equal(Object.hasOwn(responseBody.user, 'passwordHash'), false);
  assert.equal(Object.hasOwn(responseBody.user, 'password'), false);
  assert.equal(JSON.stringify(responseBody).includes(storedUser.passwordHash), false);
}

before(async () => {
  process.env.CLIENT_URL ||= 'http://localhost:5173';
  process.env.NODE_ENV = 'test';
  process.env.MSG91_AUTH_KEY = 'test-only-msg91-auth-key';
  await connectDatabase();
  server = createServer(createApp());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
  if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
  if (createdChallengeHashes.length) {
    await PatientOtpChallenge.deleteMany({ challengeHash: { $in: createdChallengeHashes } });
  }
  if (createdPendingSignupIds.length) {
    await PendingPatientSignup.deleteMany({ _id: { $in: createdPendingSignupIds } });
  }
  await disconnectDatabase();
  if (previousEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousEnvironment.nodeEnv;
  if (previousEnvironment.msg91AuthKey === undefined) delete process.env.MSG91_AUTH_KEY;
  else process.env.MSG91_AUTH_KEY = previousEnvironment.msg91AuthKey;
});

test('doctor registration persists a hashed password and pending approval status', async () => {
  const data = registrationData('doctor');
  const { status, body } = await postSignup(data);

  assert.equal(status, 201);
  assert.equal(body.success, true);
  assert.equal(body.user.role, 'doctor');
  assert.equal(body.user.approvalStatus, 'pending');
  assert.equal(body.user.registrationNumber, data.registrationNumber);
  assert.equal(body.user.specialization, data.specialization);
  assert.equal(body.user.hospital, data.hospital);
  createdUserIds.push(body.user.id);
  await assertStoredPasswordIsHashed(body.user.id, data.password, body);
});

test('receptionist registration persists role fields and pending approval status', async () => {
  const data = registrationData('receptionist');
  const { status, body } = await postSignup(data);

  assert.equal(status, 201);
  assert.equal(body.user.role, 'receptionist');
  assert.equal(body.user.approvalStatus, 'pending');
  assert.equal(body.user.employeeId, data.employeeId);
  assert.equal(body.user.department, data.department);
  assert.equal(body.user.hospital, data.hospital);
  assert.equal(body.user.shiftTiming, data.shiftTiming);
  createdUserIds.push(body.user.id);
  await assertStoredPasswordIsHashed(body.user.id, data.password, body);
});

test('patient signup creates no account until MSG91 verifies the bound mobile number', async () => {
  const data = registrationData('patient');
  const { status, body, challenge } = await startPatientSignup(data);

  assert.equal(status, 202);
  assert.equal(await User.findOne({ email: data.email }), null);
  assert.equal(challenge.purpose, 'signup');
  assert.equal(challenge.userId, undefined);
  const pendingSignup = await PendingPatientSignup.findById(challenge.pendingSignupId).select('+passwordHash');
  assert.ok(pendingSignup);
  assert.notEqual(pendingSignup.passwordHash, data.password);
  assert.equal(await bcrypt.compare(data.password, pendingSignup.passwordHash), true);
  assert.equal(challenge.password, undefined);

  const verified = await withMockedMsg91(data.mobile, () => postSignupOtp({
    challengeId: body.challengeId,
    accessToken: 'valid-test-provider-token',
  }));
  assert.equal(verified.status, 201);
  assert.equal(verified.body.user.role, 'patient');
  assert.equal(verified.body.user.accountStatus, 'active');
  assert.equal(verified.body.user.gender, data.gender);
  assert.equal(new Date(verified.body.user.dateOfBirth).toISOString().slice(0, 10), data.dateOfBirth);
  assert.equal(Object.hasOwn(verified.body.user, 'approvalStatus'), false);
  assert.equal(verified.body.authenticated, undefined);
  assert.equal(verified.cookie, null);
  createdUserIds.push(verified.body.user.id);
  await assertStoredPasswordIsHashed(verified.body.user.id, data.password, verified.body);

  const replay = await withMockedMsg91(data.mobile, () => postSignupOtp({
    challengeId: body.challengeId,
    accessToken: 'valid-test-provider-token',
  }));
  assert.equal(replay.status, 409);
  assert.equal(replay.body.code, 'OTP_ALREADY_USED');
  assert.equal(await User.countDocuments({ email: data.email }), 1);
});

test('incorrect MSG91 token does not create a patient account', async () => {
  const data = registrationData('patient');
  const started = await startPatientSignup(data);
  const result = await withMockedMsg91(data.mobile, () => postSignupOtp({
    challengeId: started.body.challengeId,
    accessToken: 'invalid-test-provider-token',
  }));

  assert.equal(result.status, 401);
  assert.equal(result.body.code, 'OTP_TOKEN_INVALID');
  assert.equal(result.cookie, null);
  assert.equal(await User.findOne({ email: data.email }), null);
});

test('expired patient signup OTP cannot create an account', async () => {
  const data = registrationData('patient');
  const started = await startPatientSignup(data);
  await PatientOtpChallenge.updateOne(
    { _id: started.challenge._id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  const result = await postSignupOtp({
    challengeId: started.body.challengeId,
    accessToken: 'valid-test-provider-token',
  });

  assert.equal(result.status, 410);
  assert.equal(result.body.code, 'OTP_EXPIRED');
  assert.equal(await User.findOne({ email: data.email }), null);
});

test('development signup OTP is denied in production', async () => {
  const previousEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.DEV_TEST_OTP_ENABLED,
    patientEmail: process.env.DEV_TEST_PATIENT_EMAIL,
  };
  process.env.NODE_ENV = 'development';
  process.env.DEV_TEST_OTP_ENABLED = 'true';
  const data = registrationData('patient');
  process.env.DEV_TEST_PATIENT_EMAIL = data.email;

  try {
    const started = await postSignup(data);
    assert.equal(started.status, 202);
    assert.equal(started.body.otpMode, 'development-test');
    assert.equal(started.body.widget, undefined);
    assert.equal(started.body.testOtp, undefined);
    createdChallengeHashes.push(hashPatientOtpChallenge(started.body.challengeId));
    const challenge = await PatientOtpChallenge.findOne({
      challengeHash: hashPatientOtpChallenge(started.body.challengeId),
    });
    createdPendingSignupIds.push(challenge.pendingSignupId);

    process.env.NODE_ENV = 'production';
    const result = await postSignupOtp({
      challengeId: started.body.challengeId,
      testOtp: '123456',
    });
    assert.equal(result.status, 403);
    assert.equal(result.body.code, 'DEV_OTP_DISABLED');
    assert.equal(result.cookie, null);
    assert.equal(await User.findOne({ email: data.email }), null);
  } finally {
    if (previousEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment.nodeEnv;
    if (previousEnvironment.enabled === undefined) delete process.env.DEV_TEST_OTP_ENABLED;
    else process.env.DEV_TEST_OTP_ENABLED = previousEnvironment.enabled;
    if (previousEnvironment.patientEmail === undefined) delete process.env.DEV_TEST_PATIENT_EMAIL;
    else process.env.DEV_TEST_PATIENT_EMAIL = previousEnvironment.patientEmail;
  }
});

test('patient signup OTP verification enforces the attempt limit', async () => {
  const previousEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    enabled: process.env.DEV_TEST_OTP_ENABLED,
    patientEmail: process.env.DEV_TEST_PATIENT_EMAIL,
  };
  const data = registrationData('patient');
  process.env.NODE_ENV = 'development';
  process.env.DEV_TEST_OTP_ENABLED = 'true';
  process.env.DEV_TEST_PATIENT_EMAIL = data.email;

  try {
    const started = await postSignup(data);
    assert.equal(started.status, 202);
    createdChallengeHashes.push(hashPatientOtpChallenge(started.body.challengeId));
    const challenge = await PatientOtpChallenge.findOne({
      challengeHash: hashPatientOtpChallenge(started.body.challengeId),
    });
    createdPendingSignupIds.push(challenge.pendingSignupId);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await postSignupOtp({
        challengeId: started.body.challengeId,
        testOtp: '000000',
      });
      assert.equal(result.status, 401);
      assert.equal(result.body.code, 'OTP_INVALID');
      assert.equal(result.cookie, null);
    }

    const exhausted = await postSignupOtp({
      challengeId: started.body.challengeId,
      testOtp: '000000',
    });
    assert.equal(exhausted.status, 429);
    assert.equal(exhausted.body.code, 'OTP_ATTEMPTS_EXCEEDED');
    assert.equal(exhausted.cookie, null);
    assert.equal(await User.findOne({ email: data.email }), null);
  } finally {
    if (previousEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment.nodeEnv;
    if (previousEnvironment.enabled === undefined) delete process.env.DEV_TEST_OTP_ENABLED;
    else process.env.DEV_TEST_OTP_ENABLED = previousEnvironment.enabled;
    if (previousEnvironment.patientEmail === undefined) delete process.env.DEV_TEST_PATIENT_EMAIL;
    else process.env.DEV_TEST_PATIENT_EMAIL = previousEnvironment.patientEmail;
  }
});

test('duplicate email is rejected even when email casing differs', async () => {
  const data = registrationData('patient');
  await completePatientSignup(data);

  const duplicate = await postSignup({
    ...registrationData('patient'),
    email: data.email.toUpperCase(),
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.success, false);
  assert.equal(duplicate.body.errors[0].field, 'email');
});

test('duplicate normalized mobile number is rejected', async () => {
  const data = registrationData('patient');
  await completePatientSignup(data);

  const formattedMobile = `${data.mobile.slice(0, 3)} (${data.mobile.slice(3, 6)}) ${data.mobile.slice(6)}`;
  const duplicate = await postSignup({
    ...registrationData('patient'),
    mobile: formattedMobile,
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.success, false);
  assert.equal(duplicate.body.errors[0].field, 'mobile');
});

test('public registration rejects admin and unknown roles', async () => {
  for (const role of ['admin', 'unknown']) {
    const { status, body } = await postSignup({ ...registrationData('patient'), role });
    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.ok(body.errors.some(error => error.field === 'role'));
  }
});

test('registration rejects missing role-specific fields and unaccepted terms', async () => {
  const doctor = registrationData('doctor');
  delete doctor.registrationNumber;
  doctor.termsAccepted = false;

  const { status, body } = await postSignup(doctor);
  assert.equal(status, 400);
  assert.equal(body.success, false);
  assert.ok(body.errors.some(error => error.field === 'registrationNumber'));
  assert.ok(body.errors.some(error => error.field === 'termsAccepted'));
});
