import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import Appointment from '../models/Appointment.js';
import DoctorProfile from '../models/DoctorProfile.js';
import MedicalRecord from '../models/MedicalRecord.js';
import Prescription from '../models/Prescription.js';
import User from '../models/User.js';
import { signAccessToken } from '../utils/jwt.js';

const createdIds = { users: [], appointments: [], records: [], prescriptions: [], profiles: [] };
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
  createdIds.users.push(user._id);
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
  createdIds.users.push(user._id);
  return user;
}

async function createDoctorProfile(doctor, overrides = {}) {
  const profile = await DoctorProfile.create({
    userId: doctor._id,
    consultationFee: 125,
    about: 'Experienced care provider',
    availability: [{
      dayOfWeek: 'Monday',
      startTime: '09:00',
      endTime: '17:00',
    }],
    ...overrides,
  });
  createdIds.profiles.push(profile._id);
  return profile;
}

async function createAppointment(patient, doctor, overrides = {}) {
  const appointmentDate = dateForWeekday('Monday');
  const appointment = await Appointment.create({
    patientId: patient._id,
    doctorId: doctor._id,
    appointmentDate,
    startTime: '10:00',
    endTime: '10:30',
    type: 'consultation',
    reason: 'Routine checkup',
    status: 'confirmed',
    slotKeys: ['0600', '0601', '0602', '0603'],
    ...overrides,
  });
  createdIds.appointments.push(appointment._id);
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

  const text = await response.text();
  let parsed = text;
  if (text && response.headers.get('Content-Type')?.includes('application/json')) {
    try { parsed = JSON.parse(text); } catch { /* ignore */ }
  }
  return { response, body: parsed };
}

before(async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not defined in .env');
  await connectDatabase();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, 'localhost', () => {
      const { port } = server.address();
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await Promise.all([
    Prescription.deleteMany({ _id: { $in: createdIds.prescriptions } }),
    MedicalRecord.deleteMany({ _id: { $in: createdIds.records } }),
    Appointment.deleteMany({ _id: { $in: createdIds.appointments } }),
    DoctorProfile.deleteMany({ _id: { $in: createdIds.profiles } }),
    User.deleteMany({ _id: { $in: createdIds.users } }),
  ]);
  if (server) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
});

test('Doctor can create medical record for confirmed appointment', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    recordType: 'consultation',
    title: 'Initial consultation',
    description: 'Patient presented with mild symptoms',
    diagnosis: 'Common cold',
    treatmentNotes: 'Rest and fluids recommended',
  };

  const { response, body } = await request('/api/medical-records', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 201);
  assert.strictEqual(body.success, true);
  assert.ok(body.record);
  assert.strictEqual(body.record.title, 'Initial consultation');
  assert.strictEqual(body.record.recordType, 'consultation');
  assert.strictEqual(body.record.diagnosis, 'Common cold');
  assert.strictEqual(body.record.patientId.toString(), patient._id.toString());
  assert.strictEqual(body.record.doctorId.toString(), doctor._id.toString());

  createdIds.records.push(new mongoose.Types.ObjectId(body.record._id));
});

test('Doctor can create medical record for completed appointment', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'completed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    recordType: 'diagnosis',
    title: 'Follow-up diagnosis',
    diagnosis: 'Hypertension stage 1',
    treatmentNotes: 'Lifestyle modifications and medication prescribed',
  };

  const { response, body } = await request('/api/medical-records', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 201);
  assert.ok(body.record);
  assert.strictEqual(body.record.recordType, 'diagnosis');

  createdIds.records.push(new mongoose.Types.ObjectId(body.record._id));
});

test('Doctor cannot create medical record without confirmed appointment', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);

  const payload = {
    patientId: patient._id.toString(),
    recordType: 'consultation',
    title: 'Unauthorized record',
  };

  const { response, body } = await request('/api/medical-records', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 403);
  assert.strictEqual(body.success, false);
  assert.ok(body.message.includes('confirmed or completed appointment'));
});

test('Doctor cannot create medical record for another doctor\'s patient', async () => {
  const doctor1 = await createDoctor();
  const doctor2 = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor1);
  await createDoctorProfile(doctor2);
  const appointment = await createAppointment(patient, doctor1, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    recordType: 'consultation',
    title: 'Unauthorized access attempt',
  };

  const { response, body } = await request('/api/medical-records', { method: 'POST', user: doctor2, body: payload });

  assert.strictEqual(response.status, 403);
  assert.strictEqual(body.success, false);
});

test('Doctor can create prescription with multiple medications', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    medications: [
      { name: 'Amoxicillin 500mg', dosage: '500mg', frequency: 'Three times daily', duration: '7 days', instructions: 'Take with food' },
      { name: 'Paracetamol 500mg', dosage: '500mg', frequency: 'As needed', duration: '5 days', instructions: 'Maximum 4 doses per day' },
    ],
    diagnosis: 'Bacterial infection',
    notes: 'Complete the full antibiotic course',
  };

  const { response, body } = await request('/api/prescriptions', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 201);
  assert.strictEqual(body.success, true);
  assert.ok(body.prescription);
  assert.strictEqual(body.prescription.diagnosis, 'Bacterial infection');
  assert.strictEqual(body.prescription.medications.length, 2);
  assert.strictEqual(body.prescription.medications[0].name, 'Amoxicillin 500mg');
  assert.strictEqual(body.prescription.medications[1].frequency, 'As needed');

  createdIds.prescriptions.push(new mongoose.Types.ObjectId(body.prescription._id));
});

test('Prescription requires at least one medication', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    medications: [],
  };

  const { response, body } = await request('/api/prescriptions', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 400);
  assert.strictEqual(body.success, false);
  assert.ok(body.message.includes('at least one medication'));
});

test('Patient can view their own medical records', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const record = await MedicalRecord.create({
    patientId: patient._id,
    doctorId: doctor._id,
    appointmentId: appointment._id,
    recordType: 'consultation',
    title: 'Patient viewable record',
    diagnosis: 'Test diagnosis',
  });
  createdIds.records.push(record._id);

  const { response, body } = await request('/api/medical-records', { method: 'GET', user: patient });

  assert.strictEqual(response.status, 200);
  assert.strictEqual(body.success, true);
  assert.ok(Array.isArray(body.records));
  const found = body.records.find(r => r._id === record._id.toString());
  assert.ok(found);
  assert.strictEqual(found.title, 'Patient viewable record');
});

test('Patient cannot view another patient\'s medical records', async () => {
  const doctor = await createDoctor();
  const patient1 = await createPatient();
  const patient2 = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient1, doctor, { status: 'confirmed' });

  const record = await MedicalRecord.create({
    patientId: patient1._id,
    doctorId: doctor._id,
    appointmentId: appointment._id,
    recordType: 'consultation',
    title: 'Private record',
  });
  createdIds.records.push(record._id);

  const { response, body } = await request(`/api/medical-records/${record._id}`, { method: 'GET', user: patient2 });

  assert.strictEqual(response.status, 403);
  assert.strictEqual(body.success, false);
});

test('Patient can view their own prescriptions', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const prescription = await Prescription.create({
    patientId: patient._id,
    doctorId: doctor._id,
    appointmentId: appointment._id,
    medications: [{ name: 'Test Medicine', dosage: '10mg', frequency: 'Daily', duration: '30 days' }],
  });
  createdIds.prescriptions.push(prescription._id);

  const { response, body } = await request('/api/prescriptions', { method: 'GET', user: patient });

  assert.strictEqual(response.status, 200);
  assert.strictEqual(body.success, true);
  assert.ok(Array.isArray(body.prescriptions));
  const found = body.prescriptions.find(p => p._id === prescription._id.toString());
  assert.ok(found);
  assert.strictEqual(found.medications[0].name, 'Test Medicine');
});

test('Patient cannot view another patient\'s prescription', async () => {
  const doctor = await createDoctor();
  const patient1 = await createPatient();
  const patient2 = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient1, doctor, { status: 'confirmed' });

  const prescription = await Prescription.create({
    patientId: patient1._id,
    doctorId: doctor._id,
    appointmentId: appointment._id,
    medications: [{ name: 'Private Medicine', dosage: '5mg', frequency: 'Twice daily', duration: '14 days' }],
  });
  createdIds.prescriptions.push(prescription._id);

  const { response, body } = await request(`/api/prescriptions/${prescription._id}`, { method: 'GET', user: patient2 });

  assert.strictEqual(response.status, 403);
  assert.strictEqual(body.success, false);
});

test('Receptionist cannot create medical records', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  const receptionist = await User.create({
    fullName: `Receptionist ${suffix()}`,
    email: `receptionist-${suffix()}@example.com`,
    mobile: `+1555${suffix().slice(0, 10)}`,
    passwordHash: 'test-only-password-hash',
    role: 'receptionist',
    termsAcceptedAt: new Date(),
    approvalStatus: 'approved',
    accountStatus: 'active',
    employeeId: `EMP-${suffix()}`,
    department: 'Front Desk',
    hospitalName: 'DocCare Test Clinic',
    shiftTiming: 'Morning',
  });
  createdIds.users.push(receptionist._id);
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    recordType: 'consultation',
    title: 'Unauthorized receptionist record',
  };

  const { response, body } = await request('/api/medical-records', { method: 'POST', user: receptionist, body: payload });

  assert.strictEqual(response.status, 403);
  assert.strictEqual(body.success, false);
});

test('Receptionist cannot create prescriptions', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  const receptionist = await User.create({
    fullName: `Receptionist ${suffix()}`,
    email: `receptionist-${suffix()}@example.com`,
    mobile: `+1555${suffix().slice(0, 10)}`,
    passwordHash: 'test-only-password-hash',
    role: 'receptionist',
    termsAcceptedAt: new Date(),
    approvalStatus: 'approved',
    accountStatus: 'active',
    employeeId: `EMP-${suffix()}`,
    department: 'Front Desk',
    hospitalName: 'DocCare Test Clinic',
    shiftTiming: 'Morning',
  });
  createdIds.users.push(receptionist._id);
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    medications: [{ name: 'Test Med', dosage: '10mg', frequency: 'Daily', duration: '7 days' }],
  };

  const { response, body } = await request('/api/prescriptions', { method: 'POST', user: receptionist, body: payload });

  assert.strictEqual(response.status, 403);
  assert.strictEqual(body.success, false);
});

test('Doctor can view appointment details with patient info', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed', reason: 'Detailed consultation' });

  const { response, body } = await request(`/api/appointments/${appointment._id}`, { method: 'GET', user: doctor });

  assert.strictEqual(response.status, 200);
  assert.strictEqual(body.success, true);
  assert.ok(body.appointment);
  assert.ok(body.appointment.patientId);
  assert.strictEqual(body.appointment.patientId.fullName, patient.fullName);
  assert.strictEqual(body.appointment.patientId.mobile, patient.mobile);
  assert.strictEqual(body.appointment.reason, 'Detailed consultation');
});

test('Prescription medication validation enforces required fields', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    appointmentId: appointment._id.toString(),
    medications: [
      { name: 'Incomplete Med', dosage: '10mg' },
    ],
  };

  const { response, body } = await request('/api/prescriptions', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 400);
  assert.strictEqual(body.success, false);
});

test('Doctor can query medical records for specific patient', async () => {
  const doctor = await createDoctor();
  const patient1 = await createPatient();
  const patient2 = await createPatient();
  await createDoctorProfile(doctor);
  const app1 = await createAppointment(patient1, doctor, { status: 'confirmed', startTime: '10:00', endTime: '10:30', slotKeys: ['0600', '0601', '0602', '0603'] });
  const app2 = await createAppointment(patient2, doctor, { status: 'confirmed', startTime: '11:00', endTime: '11:30', slotKeys: ['0660', '0661', '0662', '0663'] });

  const record1 = await MedicalRecord.create({
    patientId: patient1._id,
    doctorId: doctor._id,
    appointmentId: app1._id,
    recordType: 'consultation',
    title: 'Patient 1 record',
  });
  const record2 = await MedicalRecord.create({
    patientId: patient2._id,
    doctorId: doctor._id,
    appointmentId: app2._id,
    recordType: 'consultation',
    title: 'Patient 2 record',
  });
  createdIds.records.push(record1._id, record2._id);

  const { response, body } = await request(`/api/medical-records?patientId=${patient1._id}`, { method: 'GET', user: doctor });

  assert.strictEqual(response.status, 200);
  assert.ok(body.records);
  const foundPatient1 = body.records.find(r => r._id === record1._id.toString());
  const foundPatient2 = body.records.find(r => r._id === record2._id.toString());
  assert.ok(foundPatient1, 'Should find patient 1 record');
  assert.ok(!foundPatient2, 'Should not find patient 2 record when filtering by patient 1');
});

test('Doctor can create prescription without appointment reference', async () => {
  const doctor = await createDoctor();
  const patient = await createPatient();
  await createDoctorProfile(doctor);
  const appointment = await createAppointment(patient, doctor, { status: 'confirmed' });

  const payload = {
    patientId: patient._id.toString(),
    medications: [{ name: 'General Med', dosage: '5mg', frequency: 'Once daily', duration: '30 days' }],
    notes: 'General prescription without specific appointment',
  };

  const { response, body } = await request('/api/prescriptions', { method: 'POST', user: doctor, body: payload });

  assert.strictEqual(response.status, 201);
  assert.ok(body.prescription);
  assert.strictEqual(body.prescription.notes, 'General prescription without specific appointment');

  createdIds.prescriptions.push(new mongoose.Types.ObjectId(body.prescription._id));
});
