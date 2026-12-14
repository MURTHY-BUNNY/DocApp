import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import AdminAuditLog from '../models/AdminAuditLog.js';
import DoctorProfile from '../models/DoctorProfile.js';
import User from '../models/User.js';
import { signAccessToken } from '../utils/jwt.js';

const createdUserIds = [];
let server;
let baseUrl;

function suffix() {
  return randomBytes(8).toString('hex');
}

async function createAdmin() {
  const unique = suffix();
  const admin = await User.create({
    fullName: 'DocCare Delete Profile Test Admin',
    email: `admin-profile-delete-${unique}@example.com`,
    mobile: `+1555${BigInt(`0x${unique}`).toString().slice(0, 10)}`,
    passwordHash: 'test-only-password-hash',
    role: 'admin',
    termsAcceptedAt: new Date(),
  });
  createdUserIds.push(admin._id);
  return admin;
}

async function createDoctor() {
  const unique = suffix();
  const doctor = await User.create({
    fullName: 'DocCare Delete Profile Test Doctor',
    email: `doctor-profile-delete-${unique}@example.com`,
    mobile: `+1555${BigInt(`0x${unique}`).toString().slice(0, 10)}`,
    passwordHash: 'test-only-password-hash',
    role: 'doctor',
    termsAcceptedAt: new Date(),
    approvalStatus: 'approved',
    accountStatus: 'active',
    registrationNumber: `REG-${unique}`,
    specialization: 'Cardiology',
    qualifications: 'MBBS, MD',
    experience: 8,
    hospitalName: 'DocCare Test Clinic',
  });
  createdUserIds.push(doctor._id);
  return doctor;
}

async function createProfile(doctor) {
  return DoctorProfile.create({
    userId: doctor._id,
    consultationFee: 125,
    about: 'Test doctor profile.',
    languages: ['English'],
    clinicAddress: 'DocCare Test Clinic',
    consultationType: 'in-person',
  });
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

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.CLIENT_URL ||= 'http://localhost:5173';
  process.env.JWT_SECRET = 'doccare-admin-delete-profile-test-secret-0123456789';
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
    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
  if (createdUserIds.length) {
    await DoctorProfile.deleteMany({ userId: { $in: createdUserIds } });
    await AdminAuditLog.deleteMany({
      targetType: 'user',
      targetId: { $in: createdUserIds },
      action: 'doctor.profile.delete',
    });
    await User.deleteMany({ _id: { $in: createdUserIds } });
  }
  await disconnectDatabase();
});

test('admin can delete a DoctorProfile and the linked Doctor User remains untouched', async () => {
  const admin = await createAdmin();
  const doctor = await createDoctor();
  const profile = await createProfile(doctor);
  const beforeDeletion = await User.findById(doctor._id).lean();

  const result = await request(`/api/admin/doctors/${doctor.id}/profile`, {
    method: 'DELETE',
    user: admin,
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.success, true);
  assert.equal(result.body.message, 'Doctor profile deleted successfully.');
  assert.equal(result.body.userId, doctor.id);
  assert.equal(result.body.deletedProfileId, profile.id);
  assert.equal(await DoctorProfile.countDocuments({ _id: profile._id }), 0);

  const afterDeletion = await User.findById(doctor._id).lean();
  assert.ok(afterDeletion);
  assert.equal(afterDeletion.fullName, beforeDeletion.fullName);
  assert.equal(afterDeletion.email, beforeDeletion.email);
  assert.equal(afterDeletion.mobile, beforeDeletion.mobile);
  assert.equal(afterDeletion.role, beforeDeletion.role);
  assert.equal(afterDeletion.approvalStatus, beforeDeletion.approvalStatus);
  assert.equal(afterDeletion.accountStatus, beforeDeletion.accountStatus);
  assert.equal(afterDeletion.registrationNumber, beforeDeletion.registrationNumber);
  assert.equal(afterDeletion.specialization, beforeDeletion.specialization);
  assert.equal(afterDeletion.qualifications, beforeDeletion.qualifications);
  assert.equal(afterDeletion.experience, beforeDeletion.experience);
  assert.equal(afterDeletion.hospitalName, beforeDeletion.hospitalName);
});

test('invalid MongoDB ID returns 400', async () => {
  const admin = await createAdmin();
  const result = await request('/api/admin/doctors/not-an-object-id/profile', {
    method: 'DELETE',
    user: admin,
  });
  assert.equal(result.status, 400);
});

test('missing Doctor returns 404', async () => {
  const admin = await createAdmin();
  const missingId = new mongoose.Types.ObjectId();
  const result = await request(`/api/admin/doctors/${missingId}/profile`, {
    method: 'DELETE',
    user: admin,
  });
  assert.equal(result.status, 404);
  assert.equal(result.body.code, 'DOCTOR_NOT_FOUND');
});

test('missing DoctorProfile returns 404 and preserves the User', async () => {
  const admin = await createAdmin();
  const doctor = await createDoctor();

  const result = await request(`/api/admin/doctors/${doctor.id}/profile`, {
    method: 'DELETE',
    user: admin,
  });

  assert.equal(result.status, 404);
  assert.equal(result.body.code, 'DOCTOR_PROFILE_NOT_FOUND');
  assert.ok(await User.findById(doctor._id));
});

test('unauthenticated profile deletion is rejected', async () => {
  const doctor = await createDoctor();
  await createProfile(doctor);
  const result = await request(`/api/admin/doctors/${doctor.id}/profile`, {
    method: 'DELETE',
  });
  assert.equal(result.status, 401);
});

test('non-admin profile deletion is forbidden', async () => {
  const doctor = await createDoctor();
  await createProfile(doctor);
  const otherDoctor = await createDoctor();

  const result = await request(`/api/admin/doctors/${doctor.id}/profile`, {
    method: 'DELETE',
    user: otherDoctor,
  });
  assert.equal(result.status, 403);
  assert.ok(await DoctorProfile.findOne({ userId: doctor._id }));
});

test('profile deletion creates an audit log with deleted profile and preservation details', async () => {
  const admin = await createAdmin();
  const doctor = await createDoctor();
  const profile = await createProfile(doctor);

  const result = await request(`/api/admin/doctors/${doctor.id}/profile`, {
    method: 'DELETE',
    user: admin,
  });
  assert.equal(result.status, 200);

  const audit = await AdminAuditLog.findOne({
    action: 'doctor.profile.delete',
    targetType: 'user',
    targetId: doctor._id,
  }).sort({ createdAt: -1 });

  assert.ok(audit);
  assert.equal(String(audit.adminId), String(admin._id));
  assert.equal(String(audit.changes.deletedProfileId), String(profile._id));
  assert.equal(String(audit.changes.userId), String(doctor._id));
  assert.equal(audit.changes.userAccountPreserved, true);
});
