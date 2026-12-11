import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import DoctorProfile from '../models/DoctorProfile.js';
import User from '../models/User.js';
import { signAccessToken } from '../utils/jwt.js';

const createdUserIds = [];
let server;
let baseUrl;

function suffix() {
  return randomBytes(8).toString('hex');
}

async function createDoctor({
  fullName = `Doctor ${suffix()}`,
  specialization = 'Cardiology',
  experience = 8,
  approvalStatus = 'approved',
  accountStatus = 'active',
} = {}) {
  const unique = suffix();
  const user = await User.create({
    fullName,
    email: `doctor-${unique}@example.com`,
    mobile: `+1555${BigInt(`0x${unique}`).toString().slice(0, 10)}`,
    passwordHash: 'test-only-password-hash',
    role: 'doctor',
    termsAcceptedAt: new Date(),
    approvalStatus,
    accountStatus,
    registrationNumber: `REG-${unique}`,
    specialization,
    qualifications: 'MBBS, MD',
    experience,
    hospitalName: 'DocCare Test Clinic',
  });
  createdUserIds.push(user._id);
  return user;
}

async function createPatient() {
  const unique = suffix();
  const user = await User.create({
    fullName: `Patient ${unique}`,
    email: `patient-${unique}@example.com`,
    mobile: `+1555${BigInt(`0x${unique}`).toString().slice(0, 10)}`,
    passwordHash: 'test-only-password-hash',
    role: 'patient',
    termsAcceptedAt: new Date(),
    dateOfBirth: new Date('1990-04-03'),
    gender: 'Prefer not to say',
  });
  createdUserIds.push(user._id);
  return user;
}

function profileInput(overrides = {}) {
  return {
    consultationFee: 125,
    about: 'Provides evidence-based care.',
    profileImage: 'https://example.com/doctor.jpg',
    languages: ['English', 'Hindi'],
    clinicAddress: 'North Clinic',
    consultationType: 'in-person',
    availability: [{
      dayOfWeek: 'Monday',
      startTime: '09:00',
      endTime: '17:00',
    }],
    ...overrides,
  };
}

async function request(path, { method = 'GET', user, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (user) headers.Authorization = `Bearer ${signAccessToken(user)}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    body: response.status === 204 ? undefined : await response.json(),
  };
}

async function createProfile(user, data = profileInput()) {
  const result = await request('/api/doctors/profile', {
    method: 'POST',
    user,
    body: data,
  });
  assert.equal(result.status, 201);
  return result.body.doctor;
}

before(async () => {
  process.env.CLIENT_URL ||= 'http://localhost:5173';
  process.env.JWT_SECRET = 'doccare-doctor-integration-test-secret-0123456789';
  process.env.JWT_EXPIRES_IN = '15m';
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
  if (createdUserIds.length) {
    await DoctorProfile.deleteMany({ userId: { $in: createdUserIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  await disconnectDatabase();
});

test('doctor profile creation and repeated POST update a single profile', async () => {
  const user = await createDoctor();
  const first = await request('/api/doctors/profile', {
    method: 'POST',
    user,
    body: profileInput(),
  });

  assert.equal(first.status, 201);
  assert.equal(first.body.doctor.fullName, user.fullName);
  assert.equal(first.body.doctor.specialization, user.specialization);
  assert.equal(first.body.doctor.experience, user.experience);
  assert.equal(first.body.doctor.consultationFee, 125);
  assert.equal(Object.hasOwn(first.body.doctor, 'userId'), false);

  const second = await request('/api/doctors/profile', {
    method: 'POST',
    user,
    body: profileInput({ consultationFee: 150 }),
  });
  assert.equal(second.status, 200);
  assert.equal(second.body.doctor.consultationFee, 150);
  assert.equal(await DoctorProfile.countDocuments({ userId: user._id }), 1);
});

test('profile creation rejects missing required fields, invalid fees, and malformed availability', async () => {
  const user = await createDoctor();
  for (const body of [
    { about: 'Missing fee' },
    profileInput({ consultationFee: -1 }),
    profileInput({ consultationFee: 'not-a-number' }),
    profileInput({
      availability: [{ dayOfWeek: 'Monday', startTime: '18:00', endTime: '09:00' }],
    }),
  ]) {
    const result = await request('/api/doctors/profile', { method: 'POST', user, body });
    assert.equal(result.status, 400);
    assert.equal(result.body.code, 'DOCTOR_REQUEST_INVALID');
  }
  assert.equal(await DoctorProfile.countDocuments({ userId: user._id }), 0);
});

test('doctor profile endpoints require an authenticated approved doctor', async () => {
  const approvedDoctor = await createDoctor();
  const patient = await createPatient();
  const pendingDoctor = await createDoctor({ approvalStatus: 'pending' });
  const suspendedDoctor = await createDoctor({ accountStatus: 'suspended' });

  const unauthenticated = await request('/api/doctors/profile', {
    method: 'POST',
    body: profileInput(),
  });
  assert.equal(unauthenticated.status, 401);

  for (const user of [patient, pendingDoctor, suspendedDoctor]) {
    const result = await request('/api/doctors/profile', {
      method: 'POST',
      user,
      body: profileInput(),
    });
    assert.equal(result.status, 403);
  }

  const directory = await request('/api/doctors');
  assert.equal(directory.status, 200);
  assert.equal(directory.body.doctors.some(doctor => doctor.fullName === pendingDoctor.fullName), false);
  assert.equal(directory.body.doctors.some(doctor => doctor.fullName === suspendedDoctor.fullName), false);
  assert.equal(approvedDoctor.role, 'doctor');
});

test('doctor experience limits are enforced by registration and directory filters', async () => {
  const invalidDirectoryFilter = await request('/api/doctors?maxExperience=71');
  assert.equal(invalidDirectoryFilter.status, 400);
  assert.equal(invalidDirectoryFilter.body.code, 'DOCTOR_REQUEST_INVALID');

  const unique = suffix();
  const signup = await request('/api/auth/signup', {
    method: 'POST',
    body: {
      role: 'doctor',
      fullName: 'Invalid Experience Doctor',
      email: `invalid-experience-${unique}@example.com`,
      mobile: `+1555${BigInt(`0x${unique}`).toString().slice(0, 10)}`,
      password: `TestPass1!${unique}`,
      termsAccepted: true,
      registrationNumber: `REG-${unique}`,
      specialization: 'Cardiology',
      qualifications: 'MBBS',
      experience: 71,
      hospital: 'DocCare Test Clinic',
    },
  });
  assert.equal(signup.status, 400);
  assert.ok(signup.body.errors.some(error => error.field === 'experience'));
});

test('approved doctor can retrieve and update only their own public profile fields', async () => {
  const owner = await createDoctor();
  const otherDoctor = await createDoctor();
  const ownProfile = await createProfile(owner);
  const otherProfile = await createProfile(otherDoctor);

  const mine = await request('/api/doctors/me', { user: owner });
  assert.equal(mine.status, 200);
  assert.equal(mine.body.doctor.id, ownProfile.id);

  const update = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: { about: 'Updated profile text.', consultationFee: 175 },
  });
  assert.equal(update.status, 200);
  assert.equal(update.body.doctor.about, 'Updated profile text.');
  assert.equal(update.body.doctor.consultationFee, 175);

  const attemptedMassAssignment = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: {
      userId: otherDoctor.id,
      role: 'patient',
      approvalStatus: 'approved',
      accountStatus: 'suspended',
    },
  });
  assert.equal(attemptedMassAssignment.status, 400);

  const protectedProfile = await DoctorProfile.findById(otherProfile.id);
  assert.equal(protectedProfile.consultationFee, 125);
  assert.equal(String(protectedProfile.userId), String(otherDoctor._id));
});

test('directory returns approved profiles with pagination, search, and filters', async () => {
  const key = `Directory${suffix()}`;
  const doctors = [
    await createDoctor({ fullName: `${key} Alpha`, specialization: 'Cardiology', experience: 8 }),
    await createDoctor({ fullName: `${key} Beta`, specialization: 'Neurology', experience: 12 }),
    await createDoctor({ fullName: `${key} Gamma`, specialization: 'Cardiology', experience: 4 }),
  ];
  await createProfile(doctors[0], profileInput({ consultationFee: 120, clinicAddress: 'North Clinic' }));
  await createProfile(doctors[1], profileInput({ consultationFee: 200, clinicAddress: 'East Clinic' }));
  await createProfile(doctors[2], profileInput({ consultationFee: 80, clinicAddress: 'South Clinic' }));

  const firstPage = await request(`/api/doctors?search=${key}&limit=1&page=1`);
  assert.equal(firstPage.status, 200);
  assert.equal(firstPage.body.pagination.total, 3);
  assert.equal(firstPage.body.pagination.totalPages, 3);
  assert.equal(firstPage.body.pagination.page, 1);
  assert.equal(firstPage.body.doctors.length, 1);

  const secondPage = await request(`/api/doctors?search=${key}&limit=1&page=2`);
  assert.equal(secondPage.body.doctors.length, 1);
  assert.notEqual(firstPage.body.doctors[0].id, secondPage.body.doctors[0].id);

  const filtered = await request(
    `/api/doctors?search=${key}&specialization=Cardiology&minExperience=7&maxExperience=9&minFee=100&location=North`,
  );
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.pagination.total, 1);
  assert.equal(filtered.body.doctors[0].fullName, `${key} Alpha`);

  const invalidRange = await request('/api/doctors?minFee=100&maxFee=50');
  assert.equal(invalidRange.status, 400);
});

test('public doctor details return 404 for nonexistent, unapproved, or suspended doctors', async () => {
  const pending = await createDoctor({ approvalStatus: 'pending' });
  const suspended = await createDoctor({ accountStatus: 'suspended' });
  const hiddenPendingProfile = await DoctorProfile.create({
    userId: pending._id,
    consultationFee: 100,
  });
  const hiddenSuspendedProfile = await DoctorProfile.create({
    userId: suspended._id,
    consultationFee: 100,
  });

  const missing = await request(`/api/doctors/${new mongoose.Types.ObjectId()}`);
  assert.equal(missing.status, 404);
  assert.equal((await request('/api/doctors/not-an-object-id')).status, 400);
  assert.equal((await request(`/api/doctors/${hiddenPendingProfile.id}`)).status, 404);
  assert.equal((await request(`/api/doctors/${hiddenSuspendedProfile.id}`)).status, 404);
});

test('public doctor responses never expose private User account fields', async () => {
  const user = await createDoctor();
  const profile = await createProfile(user);
  const result = await request(`/api/doctors/${profile.id}`);

  assert.equal(result.status, 200);
  const serialized = JSON.stringify(result.body);
  for (const field of ['passwordHash', 'email', 'mobile', 'role', 'approvalStatus', 'accountStatus', 'userId']) {
    assert.equal(Object.hasOwn(result.body.doctor, field), false);
    assert.equal(serialized.includes(field), false);
  }
});
