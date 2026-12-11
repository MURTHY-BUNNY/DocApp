import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createServer } from 'node:http';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import Appointment from '../models/Appointment.js';
import DoctorProfile from '../models/DoctorProfile.js';
import MedicalRecord from '../models/MedicalRecord.js';
import Notification from '../models/Notification.js';
import Prescription from '../models/Prescription.js';
import User from '../models/User.js';
import { signAccessToken } from '../utils/jwt.js';

const createdUserIds = [];
const createdAppointmentIds = [];
const createdRecordIds = [];
const createdPrescriptionIds = [];
const createdNotificationIds = [];
let server;
let baseUrl;

function suffix() {
  return randomBytes(8).toString('hex');
}

function mobile() {
  return `+1555${BigInt(`0x${suffix()}`).toString().slice(0, 10)}`;
}

async function createPatient(name = 'Dashboard Patient') {
  const unique = suffix();
  const user = await User.create({
    fullName: `${name} ${unique}`,
    email: `patient-${unique}@example.com`,
    mobile: mobile(),
    passwordHash: 'test-only-password-hash',
    role: 'patient',
    termsAcceptedAt: new Date(),
    dateOfBirth: new Date('1990-04-03'),
    gender: 'Prefer not to say',
  });
  createdUserIds.push(user._id);
  return user;
}

async function createDoctor(hospitalName, approvalStatus = 'approved') {
  const unique = suffix();
  const user = await User.create({
    fullName: `Dashboard Doctor ${unique}`,
    email: `doctor-${unique}@example.com`,
    mobile: mobile(),
    passwordHash: 'test-only-password-hash',
    role: 'doctor',
    termsAcceptedAt: new Date(),
    approvalStatus,
    registrationNumber: `REG-${unique}`,
    specialization: 'Cardiology',
    qualifications: 'MBBS, MD',
    experience: 8,
    hospitalName,
  });
  createdUserIds.push(user._id);
  return user;
}

async function createReceptionist(hospitalName) {
  const unique = suffix();
  const user = await User.create({
    fullName: `Dashboard Receptionist ${unique}`,
    email: `receptionist-${unique}@example.com`,
    mobile: mobile(),
    passwordHash: 'test-only-password-hash',
    role: 'receptionist',
    termsAcceptedAt: new Date(),
    approvalStatus: 'approved',
    employeeId: `EMP-${unique}`,
    department: 'Front Desk',
    hospitalName,
    shiftTiming: 'Morning',
  });
  createdUserIds.push(user._id);
  return user;
}

async function createAppointment(patient, doctor, status = 'confirmed') {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  const appointment = await Appointment.create({
    patientId: patient._id,
    doctorId: doctor._id,
    appointmentDate: date,
    startTime: '10:00',
    endTime: '10:30',
    status,
    reason: 'Integration test appointment',
  });
  createdAppointmentIds.push(appointment._id);
  return appointment;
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
  process.env.JWT_SECRET = 'doccare-dashboard-integration-test-secret-0123456789';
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
    const userIds = { $in: createdUserIds };
    await Promise.all([
      DoctorProfile.deleteMany({ userId: userIds }),
      Appointment.deleteMany({
        $or: [
          { _id: { $in: createdAppointmentIds } },
          { patientId: userIds },
          { doctorId: userIds },
        ],
      }),
      MedicalRecord.deleteMany({
        $or: [
          { _id: { $in: createdRecordIds } },
          { patientId: userIds },
          { doctorId: userIds },
        ],
      }),
      Prescription.deleteMany({
        $or: [
          { _id: { $in: createdPrescriptionIds } },
          { patientId: userIds },
          { doctorId: userIds },
        ],
      }),
      Notification.deleteMany({
        $or: [
          { _id: { $in: createdNotificationIds } },
          { userId: userIds },
        ],
      }),
      User.deleteMany({ _id: userIds }),
    ]);
  }
  await disconnectDatabase();
});

test('role dashboards and clinical access stay within each account and clinic', async () => {
  const hospitalName = `Dashboard Clinic ${suffix()}`;
  const patient = await createPatient('Assigned Patient');
  const secondPatient = await createPatient('Clinic Patient');
  const outsidePatient = await createPatient('Outside Patient');
  const doctor = await createDoctor(hospitalName);
  const clinicDoctor = await createDoctor(hospitalName);
  const outsideDoctor = await createDoctor(`Other Clinic ${suffix()}`);
  const receptionist = await createReceptionist(hospitalName);
  const pendingDoctor = await createDoctor(hospitalName, 'pending');

  await DoctorProfile.create({ userId: doctor._id, consultationFee: 120 });
  await createAppointment(patient, doctor);
  await createAppointment(secondPatient, clinicDoctor);
  await createAppointment(outsidePatient, outsideDoctor);

  const record = await MedicalRecord.create({
    patientId: patient._id,
    doctorId: doctor._id,
    recordType: 'diagnosis',
    title: 'Integration diagnosis',
  });
  createdRecordIds.push(record._id);
  const prescription = await Prescription.create({
    patientId: patient._id,
    doctorId: doctor._id,
    medications: [{ name: 'Test medicine', dosage: '1 tablet', frequency: 'Once daily', duration: '5 days' }],
  });
  createdPrescriptionIds.push(prescription._id);
  const notification = await Notification.create({
    userId: patient._id,
    type: 'system',
    title: 'Integration notification',
    message: 'Test notification message.',
  });
  createdNotificationIds.push(notification._id);

  const patientDashboard = await request('/api/patients/dashboard', { user: patient });
  assert.equal(patientDashboard.status, 200);
  assert.equal(patientDashboard.body.dashboard.summary.upcomingAppointments, 1);
  assert.equal(patientDashboard.body.dashboard.summary.completedAppointments, 0);
  assert.equal(patientDashboard.body.dashboard.unreadNotificationCount, 1);
  assert.equal(patientDashboard.body.dashboard.recentMedicalRecords[0]._id, record.id);
  assert.equal(patientDashboard.body.dashboard.recentPrescriptions[0]._id, prescription.id);

  const doctorDashboard = await request('/api/doctors/dashboard', { user: doctor });
  assert.equal(doctorDashboard.status, 200);
  assert.equal(doctorDashboard.body.dashboard.summary.patients, 1);
  assert.equal(doctorDashboard.body.dashboard.summary.totalAppointments, 1);

  const receptionistDashboard = await request('/api/receptionists/dashboard', { user: receptionist });
  assert.equal(receptionistDashboard.status, 200);
  assert.equal(receptionistDashboard.body.dashboard.summary.patients, 2);
  assert.equal(receptionistDashboard.body.dashboard.summary.totalAppointments, 2);

  const pendingDashboard = await request('/api/doctors/dashboard', { user: pendingDoctor });
  assert.equal(pendingDashboard.status, 200);
  assert.equal(pendingDashboard.body.dashboard.restricted, true);
  assert.equal(pendingDashboard.body.dashboard.summary, undefined);
  assert.equal((await request('/api/medical-records', { user: receptionist })).status, 403);
  assert.equal((await request('/api/prescriptions', { user: receptionist })).status, 403);

  const doctorPatients = await request('/api/patients', { user: doctor });
  assert.equal(doctorPatients.status, 200);
  assert.deepEqual(doctorPatients.body.patients.map(item => item._id), [patient.id]);

  const receptionistPatients = await request('/api/patients', { user: receptionist });
  assert.equal(receptionistPatients.status, 200);
  assert.equal(receptionistPatients.body.pagination.total, 2);
  assert.equal(receptionistPatients.body.patients.some(item => item._id === outsidePatient.id), false);

  const foreignRecords = await request('/api/medical-records', { user: secondPatient });
  assert.equal(foreignRecords.status, 200);
  assert.equal(foreignRecords.body.records.length, 0);
  assert.equal((await request(`/api/medical-records/${record.id}`, { user: secondPatient })).status, 403);

  const updatedPatientProfile = await request('/api/patients/me', {
    method: 'PUT',
    user: patient,
    body: { fullName: 'Updated Dashboard Patient' },
  });
  assert.equal(updatedPatientProfile.status, 200);
  assert.equal(updatedPatientProfile.body.patient.fullName, 'Updated Dashboard Patient');
  const unverifiedMobileChange = await request('/api/patients/me', {
    method: 'PUT',
    user: patient,
    body: { mobile: mobile() },
  });
  assert.equal(unverifiedMobileChange.status, 400);
  assert.equal((await request('/api/receptionists/me', {
    method: 'PUT',
    user: receptionist,
    body: { hospitalName: `Other Clinic ${suffix()}` },
  })).status, 400);

  const unassignedRecord = await request('/api/medical-records', {
    method: 'POST',
    user: doctor,
    body: {
      patientId: outsidePatient.id,
      recordType: 'diagnosis',
      title: 'Unassigned patient record',
    },
  });
  assert.equal(unassignedRecord.status, 403);

  const unreadCount = await request('/api/notifications/unread-count', { user: patient });
  assert.equal(unreadCount.status, 200);
  assert.equal(unreadCount.body.count, 1);

  const deletedNotification = await request(`/api/notifications/${notification.id}`, {
    method: 'DELETE',
    user: patient,
  });
  assert.equal(deletedNotification.status, 204);
  assert.equal((await request(`/api/notifications/${notification.id}`, { method: 'DELETE', user: secondPatient })).status, 404);

  const appointmentDate = new Date();
  appointmentDate.setUTCDate(appointmentDate.getUTCDate() + 7);
  appointmentDate.setUTCHours(12, 0, 0, 0);
  const dateValue = appointmentDate.toISOString().slice(0, 10);
  const dayOfWeek = appointmentDate.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const doctorProfile = await DoctorProfile.findOneAndUpdate(
    { userId: doctor._id },
    { $set: { availability: [{ dayOfWeek, startTime: '09:00', endTime: '17:00' }] } },
    { returnDocument: 'after' },
  );
  const appointmentRequest = {
    doctorId: doctorProfile.id,
    appointmentDate: dateValue,
    startTime: '09:00',
    endTime: '09:30',
    reason: 'Follow-up appointment',
  };
  const createdAppointment = await request('/api/appointments', {
    method: 'POST',
    user: patient,
    body: appointmentRequest,
  });
  assert.equal(createdAppointment.status, 201);
  createdAppointmentIds.push(createdAppointment.body.appointment._id);

  const refreshedAvailability = await request(
    `/api/doctors/${doctorProfile.id}/availability?date=${dateValue}`,
  );
  assert.equal(refreshedAvailability.status, 200);
  assert.equal(
    refreshedAvailability.body.availability.slots.some(slot => slot.startTime === '09:00'),
    false,
  );

  const simultaneousBookings = await Promise.all([patient, secondPatient].map(user => request('/api/appointments', {
    method: 'POST',
    user,
    body: {
      ...appointmentRequest,
      startTime: '09:30',
      endTime: '10:00',
    },
  })));
  assert.deepEqual(simultaneousBookings.map(result => result.status).sort(), [201, 409]);
  const successfulBooking = simultaneousBookings.find(result => result.status === 201);
  createdAppointmentIds.push(successfulBooking.body.appointment._id);

  const overlappingRequest = await request('/api/appointments', {
    method: 'POST',
    user: secondPatient,
    body: appointmentRequest,
  });
  assert.equal(overlappingRequest.status, 409);
  assert.equal(overlappingRequest.body.code, 'APPOINTMENT_CONFLICT');

  const unavailableRequest = await request('/api/appointments', {
    method: 'POST',
    user: secondPatient,
    body: { ...appointmentRequest, startTime: '17:30', endTime: '18:00' },
  });
  assert.equal(unavailableRequest.status, 409);
  assert.equal(unavailableRequest.body.code, 'AVAILABILITY_CONFLICT');

  const invalidTransition = await request(`/api/appointments/${createdAppointment.body.appointment._id}/status`, {
    method: 'PATCH',
    user: doctor,
    body: { status: 'completed' },
  });
  assert.equal(invalidTransition.status, 400);

  const confirmedAppointment = await request(`/api/appointments/${createdAppointment.body.appointment._id}/status`, {
    method: 'PATCH',
    user: doctor,
    body: { status: 'confirmed' },
  });
  assert.equal(confirmedAppointment.status, 200);

  const invalidReschedule = await request(`/api/appointments/${createdAppointment.body.appointment._id}/reschedule`, {
    method: 'PATCH',
    user: doctor,
    body: { appointmentDate: dateValue, startTime: '18:00', endTime: '18:30' },
  });
  assert.equal(invalidReschedule.status, 409);
  assert.equal(invalidReschedule.body.code, 'AVAILABILITY_CONFLICT');

  const receptionistBooking = await request('/api/appointments', {
    method: 'POST',
    user: receptionist,
    body: {
      ...appointmentRequest,
      patientId: secondPatient.id,
      startTime: '11:00',
      endTime: '11:30',
    },
  });
  assert.equal(receptionistBooking.status, 201);
  createdAppointmentIds.push(receptionistBooking.body.appointment._id);

  const overlappingReschedule = await request(`/api/appointments/${createdAppointment.body.appointment._id}/reschedule`, {
    method: 'PATCH',
    user: doctor,
    body: { appointmentDate: dateValue, startTime: '11:15', endTime: '11:45' },
  });
  assert.equal(overlappingReschedule.status, 409);
  assert.equal(overlappingReschedule.body.code, 'APPOINTMENT_CONFLICT');

  const completedAppointment = await request(`/api/appointments/${createdAppointment.body.appointment._id}/status`, {
    method: 'PATCH',
    user: doctor,
    body: { status: 'completed' },
  });
  assert.equal(completedAppointment.status, 200);
  const cancelCompletedAppointment = await request(`/api/appointments/${createdAppointment.body.appointment._id}/cancel`, {
    method: 'PATCH',
    user: patient,
    body: { reason: 'Too late to cancel' },
  });
  assert.equal(cancelCompletedAppointment.status, 409);

  const outsideClinicAppointment = await Appointment.findOne({ patientId: outsidePatient._id });
  assert.equal((await request(`/api/appointments/${outsideClinicAppointment.id}`, { user: receptionist })).status, 403);
});
