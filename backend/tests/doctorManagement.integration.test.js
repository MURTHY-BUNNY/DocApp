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

function dateForWeekday(dayName) {
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  do {
    date.setUTCDate(date.getUTCDate() + 1);
  } while (weekdays[date.getUTCDay()] !== dayName);
  return date.toISOString().slice(0, 10);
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
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (user) headers.Authorization = `Bearer ${signAccessToken(user)}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: isFormData ? body : JSON.stringify(body) }),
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
  process.env.NODE_ENV = 'test';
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
    const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'doctorProfilePhotos' });
    const files = await bucket.find({ 'metadata.userId': { $in: createdUserIds.map(id => id.toString()) } }).toArray();
    await Promise.all(files.map(file => bucket.delete(file._id).catch(() => {})));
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

test('doctor availability can be loaded, edited, and removed only by an approved owner', async () => {
  const owner = await createDoctor();
  const otherDoctor = await createDoctor();
  const initial = await request('/api/doctors/me', { user: owner });
  assert.equal(initial.status, 200);
  assert.equal(initial.body.doctor.hasPublicProfile, false);
  assert.equal(initial.body.doctor.consultationFee, null);

  const created = await request('/api/doctors/profile', {
    method: 'POST',
    user: owner,
    body: profileInput({
      availability: [{ dayOfWeek: 'Monday', startTime: '09:00', endTime: '11:00' }],
    }),
  });
  assert.equal(created.status, 201);

  const invalidOverlap = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: {
      availability: [
        { dayOfWeek: 'Tuesday', startTime: '09:00', endTime: '10:30' },
        { dayOfWeek: 'Tuesday', startTime: '10:00', endTime: '11:00' },
      ],
    },
  });
  assert.equal(invalidOverlap.status, 400);

  const attemptedOtherDoctorUpdate = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: {
      userId: otherDoctor.id,
      availability: [{ dayOfWeek: 'Tuesday', startTime: '09:00', endTime: '10:00' }],
    },
  });
  assert.equal(attemptedOtherDoctorUpdate.status, 400);

  const updated = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: {
      availability: [{ dayOfWeek: 'Tuesday', startTime: '09:00', endTime: '10:00' }],
    },
  });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.body.doctor.availability, [
    { dayOfWeek: 'Tuesday', startTime: '09:00', endTime: '10:00' },
  ]);
  const refreshed = await request('/api/doctors/me', { user: owner });
  assert.deepEqual(refreshed.body.doctor.availability, updated.body.doctor.availability);

  const publicAvailability = await request(
    `/api/doctors/${created.body.doctor.id}/availability?date=${dateForWeekday('Tuesday')}`,
  );
  assert.equal(publicAvailability.status, 200);
  assert.deepEqual(publicAvailability.body.availability.slots.map(slot => slot.startTime), ['09:00', '09:30']);

  await User.updateOne({ _id: owner._id }, { $set: { approvalStatus: 'pending' } });
  const pendingUpdate = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: { availability: [] },
  });
  assert.equal(pendingUpdate.status, 403);

  await User.updateOne({ _id: owner._id }, { $set: { approvalStatus: 'approved' } });
  const removed = await request('/api/doctors/me', {
    method: 'PUT',
    user: owner,
    body: { availability: [] },
  });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.doctor.availability, []);
});

test('directory returns approved profiles with pagination, search, and filters', async () => {
  const key = `Directory${suffix()}`;
  const doctors = [
    await createDoctor({ fullName: `${key} Alpha`, specialization: 'Cardiology', experience: 8 }),
    await createDoctor({ fullName: `${key} Beta`, specialization: 'Neurology', experience: 12 }),
    await createDoctor({ fullName: `${key} Gamma`, specialization: 'Cardiology', experience: 4 }),
    await createDoctor({ fullName: `${key} Pending`, approvalStatus: 'pending' }),
    await createDoctor({ fullName: `${key} Rejected`, approvalStatus: 'rejected' }),
    await createDoctor({ fullName: `${key} Suspended`, accountStatus: 'suspended' }),
    await createDoctor({ fullName: `${key} Missing profile` }),
  ];
  await createProfile(doctors[0], profileInput({ consultationFee: 120, clinicAddress: 'North Clinic' }));
  await createProfile(doctors[1], profileInput({ consultationFee: 200, clinicAddress: 'East Clinic' }));
  await createProfile(doctors[2], profileInput({ consultationFee: 80, clinicAddress: 'South Clinic' }));
  for (const hiddenDoctor of doctors.slice(3, 6)) {
    await DoctorProfile.create({ userId: hiddenDoctor._id, consultationFee: 100 });
  }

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
  const rejected = await createDoctor({ approvalStatus: 'rejected' });
  const suspended = await createDoctor({ accountStatus: 'suspended' });
  const hiddenPendingProfile = await DoctorProfile.create({
    userId: pending._id,
    consultationFee: 100,
  });
  const hiddenRejectedProfile = await DoctorProfile.create({
    userId: rejected._id,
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
  assert.equal((await request(`/api/doctors/${hiddenRejectedProfile.id}`)).status, 404);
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

// ─── Doctor directory: required fields in public response ───────────────────

test('directory doctor entries include all required public profile fields', async () => {
  const user = await createDoctor({ specialization: 'Neurology', experience: 10 });
  await createProfile(user, profileInput({
    consultationFee: 150,
    clinicAddress: 'West Wing',
    availability: [{ dayOfWeek: 'Wednesday', startTime: '10:00', endTime: '14:00' }],
  }));

  const result = await request(`/api/doctors?search=${user.fullName}`);
  assert.equal(result.status, 200);
  assert.equal(result.body.doctors.length, 1);
  const doctor = result.body.doctors[0];
  assert.ok(doctor.id);
  assert.ok(doctor.fullName);
  assert.ok(doctor.specialization);
  assert.ok(doctor.qualifications);
  assert.equal(typeof doctor.experience, 'number');
  assert.equal(typeof doctor.consultationFee, 'number');
  assert.ok(Array.isArray(doctor.availability));
  assert.equal(doctor.availability.length, 1);
  assert.equal(doctor.availability[0].dayOfWeek, 'Wednesday');
  // Sensitive fields must not appear in directory listing
  assert.equal(Object.hasOwn(doctor, 'email'), false);
  assert.equal(Object.hasOwn(doctor, 'mobile'), false);
  assert.equal(Object.hasOwn(doctor, 'passwordHash'), false);
  assert.equal(Object.hasOwn(doctor, 'approvalStatus'), false);
  assert.equal(Object.hasOwn(doctor, 'accountStatus'), false);
});

// ─── Doctor profile: hasPublicProfile flag ───────────────────────────────────

test('getMyProfile returns hasPublicProfile false before first profile, true after', async () => {
  const user = await createDoctor();

  const before = await request('/api/doctors/me', { user });
  assert.equal(before.status, 200);
  assert.equal(before.body.doctor.hasPublicProfile, false);
  assert.equal(before.body.doctor.availability.length, 0);

  await request('/api/doctors/profile', { method: 'POST', user, body: profileInput() });

  const after = await request('/api/doctors/me', { user });
  assert.equal(after.status, 200);
  assert.equal(after.body.doctor.hasPublicProfile, true);
});

// ─── Availability: PUT /doctors/me auto-creates profile when fee is supplied ─

test('PUT /doctors/me with consultationFee creates profile if none exists', async () => {
  const user = await createDoctor();

  const result = await request('/api/doctors/me', {
    method: 'PUT',
    user,
    body: {
      consultationFee: 99,
      availability: [{ dayOfWeek: 'Friday', startTime: '09:00', endTime: '12:00' }],
    },
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.doctor.hasPublicProfile, true);
  assert.equal(result.body.doctor.consultationFee, 99);
  assert.equal(result.body.doctor.availability.length, 1);
  assert.equal(await DoctorProfile.countDocuments({ userId: user._id }), 1);
});

test('PUT /doctors/me without fee and no existing profile returns 400', async () => {
  const user = await createDoctor();
  const result = await request('/api/doctors/me', {
    method: 'PUT',
    user,
    body: { availability: [{ dayOfWeek: 'Friday', startTime: '09:00', endTime: '12:00' }] },
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.code, 'DOCTOR_PROFILE_INVALID');
});

// ─── Directory: pending, rejected, suspended doctors do not appear ───────────

test('directory hides pending, rejected, and suspended doctors even with profiles', async () => {
  const keyStr = `Visibility${suffix()}`;
  const pending = await createDoctor({ fullName: `${keyStr} Pending`, approvalStatus: 'pending' });
  const rejected = await createDoctor({ fullName: `${keyStr} Rejected`, approvalStatus: 'rejected' });
  const suspended = await createDoctor({ fullName: `${keyStr} Suspended`, accountStatus: 'suspended' });
  for (const doctor of [pending, rejected, suspended]) {
    await DoctorProfile.create({ userId: doctor._id, consultationFee: 50 });
  }

  const result = await request(`/api/doctors?search=${keyStr}`);
  assert.equal(result.status, 200);
  assert.equal(result.body.pagination.total, 0);
  assert.equal(result.body.doctors.length, 0);
});

// ─── Availability: invalid time ranges ───────────────────────────────────────

test('availability rejects invalid time ranges via profile endpoint', async () => {
  const user = await createDoctor();

  const cases = [
    // start equals end
    profileInput({ availability: [{ dayOfWeek: 'Monday', startTime: '09:00', endTime: '09:00' }] }),
    // start after end
    profileInput({ availability: [{ dayOfWeek: 'Monday', startTime: '17:00', endTime: '09:00' }] }),
    // overlapping on same day
    profileInput({
      availability: [
        { dayOfWeek: 'Monday', startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 'Monday', startTime: '11:00', endTime: '15:00' },
      ],
    }),
    // invalid day value
    profileInput({ availability: [{ dayOfWeek: 'Blursday', startTime: '09:00', endTime: '17:00' }] }),
  ];
  for (const body of cases) {
    const result = await request('/api/doctors/profile', { method: 'POST', user, body });
    assert.equal(result.status, 400, `expected 400 for: ${JSON.stringify(body.availability)}`);
  }
});

// ─── Appointment: booking against published availability ─────────────────────

test('patient cannot book outside published doctor availability', async () => {
  const Appointment = (await import('../models/Appointment.js')).default;
  const doctor = await createDoctor();
  const patient = await createPatient();

  // Create profile with availability only on Monday 09:00-12:00
  const profile = await createProfile(doctor, profileInput({
    consultationFee: 100,
    availability: [{ dayOfWeek: 'Monday', startTime: '09:00', endTime: '12:00' }],
  }));

  // Find the next Tuesday (outside availability)
  const tuesdayDate = dateForWeekday('Tuesday');

  const outside = await request('/api/appointments', {
    method: 'POST',
    user: patient,
    body: {
      doctorId: profile.id,
      appointmentDate: tuesdayDate,
      startTime: '09:00',
      endTime: '09:30',
      reason: 'General checkup',
    },
  });
  assert.equal(outside.status, 409);
  assert.equal(outside.body.code, 'AVAILABILITY_CONFLICT');

  // Cleanup
  await Appointment.deleteMany({ patientId: patient._id });
});

test('patient can book within published availability and duplicate booking is rejected', async () => {
  const Appointment = (await import('../models/Appointment.js')).default;
  const doctor = await createDoctor();
  const patient = await createPatient();
  const profile = await createProfile(doctor, profileInput({
    consultationFee: 100,
    availability: [{ dayOfWeek: 'Wednesday', startTime: '09:00', endTime: '12:00' }],
  }));
  const wednesdayDate = dateForWeekday('Wednesday');

  const first = await request('/api/appointments', {
    method: 'POST',
    user: patient,
    body: {
      doctorId: profile.id,
      appointmentDate: wednesdayDate,
      startTime: '09:00',
      endTime: '09:30',
      reason: 'Routine checkup',
    },
  });
  assert.equal(first.status, 201);
  assert.ok(first.body.appointment._id);

  // Duplicate booking for exact same slot should fail
  const duplicate = await request('/api/appointments', {
    method: 'POST',
    user: patient,
    body: {
      doctorId: profile.id,
      appointmentDate: wednesdayDate,
      startTime: '09:00',
      endTime: '09:30',
      reason: 'Second attempt same slot',
    },
  });
  assert.equal(duplicate.status, 409);

  // Cleanup
  await Appointment.deleteMany({ patientId: patient._id });
});

test('doctor without published availability cannot be booked', async () => {
  const Appointment = (await import('../models/Appointment.js')).default;
  const doctor = await createDoctor();
  const patient = await createPatient();
  const profile = await createProfile(doctor, profileInput({ availability: [] }));
  const mondayDate = dateForWeekday('Monday');

  const result = await request('/api/appointments', {
    method: 'POST',
    user: patient,
    body: {
      doctorId: profile.id,
      appointmentDate: mondayDate,
      startTime: '09:00',
      endTime: '09:30',
      reason: 'No availability test',
    },
  });
  assert.equal(result.status, 409);
  assert.equal(result.body.code, 'AVAILABILITY_NOT_FOUND');

  await Appointment.deleteMany({ patientId: patient._id });
});

test('doctor can view their own appointments and patient cannot access another patient appointments', async () => {
  const Appointment = (await import('../models/Appointment.js')).default;
  const doctor = await createDoctor();
  const patientA = await createPatient();
  const patientB = await createPatient();
  const profile = await createProfile(doctor, profileInput({
    availability: [{ dayOfWeek: 'Thursday', startTime: '09:00', endTime: '17:00' }],
  }));
  const thursdayDate = dateForWeekday('Thursday');

  // Book appointment for patient A
  await request('/api/appointments', {
    method: 'POST',
    user: patientA,
    body: {
      doctorId: profile.id,
      appointmentDate: thursdayDate,
      startTime: '10:00',
      endTime: '10:30',
      reason: 'Follow-up visit',
    },
  });

  // Doctor sees their appointments
  const doctorView = await request('/api/appointments', { user: doctor });
  assert.equal(doctorView.status, 200);
  assert.ok(doctorView.body.appointments.some(appt => appt.doctorId._id.toString() === doctor._id.toString() || appt.doctorId.toString() === doctor._id.toString()));

  // Patient A sees their appointment
  const patientAView = await request('/api/appointments', { user: patientA });
  assert.equal(patientAView.status, 200);
  const patientAIds = patientAView.body.appointments.map(appt =>
    (appt.patientId?._id || appt.patientId)?.toString(),
  );
  assert.ok(patientAIds.every(id => id === patientA._id.toString()));

  // Patient B cannot see patient A's appointments (only their own — which is 0)
  const patientBView = await request('/api/appointments', { user: patientB });
  assert.equal(patientBView.status, 200);
  assert.equal(patientBView.body.appointments.length, 0);

  // Cleanup
  await Appointment.deleteMany({ doctorId: doctor._id });
});

test('approved doctor can upload, replace, retrieve, and remove a profile photo', async () => {
  const doctor = await createDoctor();
  await createProfile(doctor, profileInput());

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from('test-png-data'),
  ]);
  const form = new FormData();
  form.append('photo', new Blob([png], { type: 'image/png' }), 'doctor.png');
  const uploaded = await request('/api/doctors/me/photo', { method: 'PUT', user: doctor, body: form });
  assert.equal(uploaded.status, 200);
  assert.match(uploaded.body.doctor.profileImage, /^\/api\/doctors\/photo\//);

  const profile = await DoctorProfile.findOne({ userId: doctor._id });
  assert.ok(profile.profilePhotoFileId);
  const photoUrl = `/api/doctors/photo/${profile._id}`;
  const retrieved = await fetch(`${baseUrl}${photoUrl}`);
  assert.equal(retrieved.status, 200);
  assert.equal(retrieved.headers.get('content-type'), 'image/png');

  const replacement = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from('replacement-png-data'),
  ]);
  const replacementForm = new FormData();
  replacementForm.append('photo', new Blob([replacement], { type: 'image/png' }), 'replacement.png');
  const replaced = await request('/api/doctors/me/photo', { method: 'PUT', user: doctor, body: replacementForm });
  assert.equal(replaced.status, 200);
  const refreshedProfile = await DoctorProfile.findOne({ userId: doctor._id });
  assert.notEqual(String(refreshedProfile.profilePhotoFileId), String(profile.profilePhotoFileId));

  const removed = await request('/api/doctors/me/photo', { method: 'DELETE', user: doctor });
  assert.equal(removed.status, 200);
  const removedProfile = await DoctorProfile.findOne({ userId: doctor._id });
  assert.equal(removedProfile.profilePhotoFileId, undefined);
});

test('profile photo upload rejects invalid formats and oversized files', async () => {
  const doctor = await createDoctor();
  await createProfile(doctor, profileInput());

  const invalidForm = new FormData();
  invalidForm.append('photo', new Blob(['not an image'], { type: 'text/plain' }), 'notes.txt');
  const invalid = await request('/api/doctors/me/photo', { method: 'PUT', user: doctor, body: invalidForm });
  assert.equal(invalid.status, 415);
  assert.equal(invalid.body.code, 'DOCTOR_PHOTO_FORMAT_INVALID');

  const spoofForm = new FormData();
  spoofForm.append('photo', new Blob(['not really a png'], { type: 'image/png' }), 'spoof.png');
  const spoof = await request('/api/doctors/me/photo', { method: 'PUT', user: doctor, body: spoofForm });
  assert.equal(spoof.status, 415);

  const oversizedForm = new FormData();
  oversizedForm.append('photo', new Blob([new Uint8Array(2 * 1024 * 1024 + 1)], { type: 'image/png' }), 'large.png');
  const oversized = await request('/api/doctors/me/photo', { method: 'PUT', user: doctor, body: oversizedForm });
  assert.equal(oversized.status, 413);
  assert.equal(oversized.body.code, 'DOCTOR_PHOTO_TOO_LARGE');
});

test('another doctor cannot upload or replace someone else profile photo', async () => {
  const owner = await createDoctor();
  const other = await createDoctor();
  await createProfile(owner, profileInput());

  const form = new FormData();
  form.append('photo', new Blob([Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from('other-doctor-photo'),
  ])], { type: 'image/png' }), 'other.png');
  const result = await request('/api/doctors/me/photo', { method: 'PUT', user: other, body: form });
  assert.equal(result.status, 200);

  const ownerProfile = await DoctorProfile.findOne({ userId: owner._id });
  assert.equal(ownerProfile.profilePhotoFileId, undefined);
  const otherProfile = await DoctorProfile.findOne({ userId: other._id });
  assert.ok(otherProfile.profilePhotoFileId);
});

test('approved doctor without fee or photo remains in public directory', async () => {
  const key = `NoFee${suffix()}`;
  const doctor = await createDoctor({ fullName: key, specialization: 'General Medicine' });
  await DoctorProfile.create({ userId: doctor._id });

  const listed = await request(`/api/doctors?search=${key}`);
  assert.equal(listed.status, 200);
  assert.equal(listed.body.doctors.length, 1);
  assert.equal(listed.body.doctors[0].fullName, key);
  assert.equal(listed.body.doctors[0].consultationFee, undefined);
  assert.equal(listed.body.doctors[0].profileImage, null);
});
