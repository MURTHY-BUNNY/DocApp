import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import MedicalRecord from '../models/MedicalRecord.js';
import Prescription from '../models/Prescription.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import DoctorProfile from '../models/DoctorProfile.js';
import HttpError from '../utils/HttpError.js';

function objectId(value, field = 'id') {
  if (!mongoose.isValidObjectId(value)) throw new HttpError(400, `The ${field} is invalid.`, field, 'INVALID_ID');
  return new mongoose.Types.ObjectId(value);
}

function timeMinutes(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function appointmentDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

async function ensurePatientAndDoctor(patientId, doctorId) {
  const [patient, doctor] = await Promise.all([
    User.findOne({ _id: patientId, role: 'patient', accountStatus: 'active' }).select('_id'),
    User.findOne({ _id: doctorId, role: 'doctor', approvalStatus: 'approved', accountStatus: 'active' }).select('_id'),
  ]);
  if (!patient) throw new HttpError(404, 'The patient was not found or is inactive.', undefined, 'PATIENT_NOT_FOUND');
  if (!doctor) throw new HttpError(404, 'The doctor was not found or is not approved.', undefined, 'DOCTOR_NOT_FOUND');
}

async function ensureDoctorPatientAssignment(patientId, doctorId, appointmentId) {
  const filter = {
    patientId,
    doctorId,
    status: { $in: ['confirmed', 'completed'] },
  };
  if (appointmentId) filter._id = objectId(appointmentId, 'appointmentId');
  if (!await Appointment.exists(filter)) {
    throw new HttpError(403, 'You can only add clinical information for a patient with a confirmed or completed appointment.', undefined, 'PATIENT_ASSIGNMENT_REQUIRED');
  }
}

async function getReceptionistDoctorIds(req) {
  const receptionist = await User.findById(req.user.id).select('hospitalName');
  if (!receptionist?.hospitalName) return [];
  return User.distinct('_id', {
    role: 'doctor',
    hospitalName: receptionist.hospitalName,
    approvalStatus: 'approved',
    accountStatus: 'active',
  });
}

async function getOwnedAppointment(id, req) {
  const appointment = await Appointment.findById(objectId(id));
  if (!appointment) throw new HttpError(404, 'Appointment was not found.', undefined, 'APPOINTMENT_NOT_FOUND');
  if (req.user.role === 'patient' && appointment.patientId.toString() !== req.user.id) {
    throw new HttpError(403, 'You cannot access another patient’s appointment.', undefined, 'APPOINTMENT_FORBIDDEN');
  }
  if (req.user.role === 'doctor' && appointment.doctorId.toString() !== req.user.id) {
    throw new HttpError(403, 'You cannot access another doctor’s appointment.', undefined, 'APPOINTMENT_FORBIDDEN');
  }
  if (req.user.role === 'receptionist') {
    const doctorIds = await getReceptionistDoctorIds(req);
    if (!doctorIds.some(id => id.toString() === appointment.doctorId.toString())) {
      throw new HttpError(403, 'You cannot access appointments outside your clinic.', undefined, 'APPOINTMENT_FORBIDDEN');
    }
  }
  return appointment;
}

async function ensureAppointmentSlot(doctorId, date, startTime, endTime, excludingId) {
  const start = timeMinutes(startTime);
  const end = timeMinutes(endTime);
  if (start === null || end === null || end <= start) {
    throw new HttpError(400, 'A valid start and end time are required.', undefined, 'APPOINTMENT_REQUEST_INVALID');
  }
  const requestedDate = date.toISOString().slice(0, 10);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  if (requestedDate < today) {
    throw new HttpError(400, 'Appointment date must be today or a future date.', 'appointmentDate', 'APPOINTMENT_REQUEST_INVALID');
  }
  if (requestedDate === today && start <= now.getUTCHours() * 60 + now.getUTCMinutes()) {
    throw new HttpError(400, 'Appointment time must be in the future.', 'startTime', 'APPOINTMENT_REQUEST_INVALID');
  }

  const profile = await DoctorProfile.findOne({ userId: doctorId }).select('availability');
  if (!profile || !profile.availability?.length) {
    throw new HttpError(409, 'The doctor has not published availability.', undefined, 'AVAILABILITY_NOT_FOUND');
  }
  const day = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const available = profile.availability.some(slot => {
    const slotStart = timeMinutes(slot.startTime);
    const slotEnd = timeMinutes(slot.endTime);
    return slot.dayOfWeek === day && slotStart !== null && slotEnd !== null
      && slotStart <= start && slotEnd >= end;
  });
  if (!available) throw new HttpError(409, 'The selected time is outside the doctor’s availability.', undefined, 'AVAILABILITY_CONFLICT');

  const dateStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dateEnd = new Date(dateStart);
  dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);
  const overlapFilter = {
    doctorId,
    appointmentDate: { $gte: dateStart, $lt: dateEnd },
    status: { $nin: ['cancelled', 'rejected'] },
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  };
  if (excludingId) overlapFilter._id = { $ne: excludingId };
  if (await Appointment.exists(overlapFilter)) {
    throw new HttpError(409, 'The doctor already has an appointment at this time.', undefined, 'APPOINTMENT_CONFLICT');
  }
}

function appointmentSlotKeys(startTime, endTime) {
  const start = timeMinutes(startTime);
  const end = timeMinutes(endTime);
  return Array.from({ length: end - start }, (_value, index) => String(start + index).padStart(4, '0'));
}

async function createNotification(userId, type, title, message, relatedId, relatedModel) {
  await Notification.create({ userId, type, title, message, relatedId, relatedModel });
}

export async function listAppointments(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const filter = {};
    if (req.user.role === 'patient') filter.patientId = req.user.id;
    if (req.user.role === 'doctor') filter.doctorId = req.user.id;
    if (req.user.role === 'receptionist') filter.doctorId = { $in: await getReceptionistDoctorIds(req) };
    if (req.query.status) filter.status = req.query.status;
    const [appointments, total] = await Promise.all([
      Appointment.find(filter).populate('patientId', 'fullName email mobile').populate('doctorId', 'fullName specialization').sort({ appointmentDate: -1, startTime: 1 }).skip((page - 1) * limit).limit(limit),
      Appointment.countDocuments(filter),
    ]);
    res.json({ success: true, appointments, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
}

export async function getAppointment(req, res, next) {
  try {
    const appointment = await getOwnedAppointment(req.params.id, req);
    await appointment.populate('patientId', 'fullName email mobile');
    await appointment.populate('doctorId', 'fullName specialization');
    res.json({ success: true, appointment });
  } catch (error) { next(error); }
}

export async function createAppointment(req, res, next) {
  try {
    const { doctorId, appointmentDate, startTime, endTime, type = 'consultation', reason } = req.body || {};
    if (!doctorId || !appointmentDate || !startTime || !endTime
      || typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500) {
      throw new HttpError(400, 'Doctor, date, time, and reason are required.', undefined, 'APPOINTMENT_REQUEST_INVALID');
    }
    if (!['consultation', 'follow-up', 'emergency'].includes(type)) {
      throw new HttpError(400, 'The appointment type is invalid.', 'type', 'APPOINTMENT_REQUEST_INVALID');
    }
    let doctorObjectId = objectId(doctorId, 'doctorId');
    const profileById = await DoctorProfile.findById(doctorObjectId).select('userId');
    if (profileById) doctorObjectId = profileById.userId;
    const patientObjectId = req.user.role === 'patient'
      ? objectId(req.user.id, 'patientId')
      : objectId(req.body.patientId, 'patientId');
    if (req.user.role === 'receptionist') {
      const doctorIds = await getReceptionistDoctorIds(req);
      if (!doctorIds.some(id => id.toString() === doctorObjectId.toString())) {
        throw new HttpError(403, 'You cannot book appointments outside your clinic.', undefined, 'APPOINTMENT_FORBIDDEN');
      }
    }
    await ensurePatientAndDoctor(patientObjectId, doctorObjectId);
    const date = appointmentDateFromBody(appointmentDate);
    await ensureAppointmentSlot(doctorObjectId, date, startTime, endTime);
    let appointment;
    try {
      appointment = await Appointment.create({
        patientId: patientObjectId,
        doctorId: doctorObjectId,
        appointmentDate: date,
        startTime,
        endTime,
        slotKeys: appointmentSlotKeys(startTime, endTime),
        type,
        reason,
      });
    } catch (error) {
      if (error?.code === 11000) {
        throw new HttpError(409, 'The doctor already has an appointment at this time.', undefined, 'APPOINTMENT_CONFLICT');
      }
      throw error;
    }
    await Promise.all([
      createNotification(patientObjectId, 'appointment', 'Appointment requested', 'Your appointment request has been submitted.', appointment.id, 'Appointment'),
      createNotification(doctorObjectId, 'appointment', 'New appointment request', 'A patient submitted an appointment request.', appointment.id, 'Appointment'),
    ]);
    res.status(201).json({ success: true, appointment });
  } catch (error) { next(error); }
}

function appointmentDateFromBody(value) {
  const date = appointmentDate(value);
  if (!date) throw new HttpError(400, 'Enter a valid appointment date.', 'appointmentDate', 'APPOINTMENT_REQUEST_INVALID');
  return date;
}

export async function updateAppointmentStatus(req, res, next) {
  try {
    const appointment = await getOwnedAppointment(req.params.id, req);
    const validTransition = (appointment.status === 'pending'
      && ['confirmed', 'rejected'].includes(req.body?.status))
      || (req.user.role === 'doctor' && appointment.status === 'confirmed' && req.body?.status === 'completed');
    if (!validTransition) {
      throw new HttpError(400, 'The appointment status is invalid.', undefined, 'APPOINTMENT_REQUEST_INVALID');
    }
    appointment.status = req.body.status;
    if (req.body.status === 'rejected') appointment.slotKeys = [];
    await appointment.save();
    await createNotification(appointment.patientId, 'appointment', 'Appointment status updated', `Your appointment is now ${appointment.status}.`, appointment.id, 'Appointment');
    res.json({ success: true, appointment });
  } catch (error) { next(error); }
}

export async function cancelAppointment(req, res, next) {
  try {
    const appointment = await getOwnedAppointment(req.params.id, req);
    if (!['pending', 'confirmed'].includes(appointment.status)) {
      throw new HttpError(409, 'Only pending or confirmed appointments can be cancelled.', undefined, 'APPOINTMENT_STATUS_CONFLICT');
    }
    appointment.status = 'cancelled';
    appointment.cancelledBy = req.user.id;
    appointment.cancelledAt = new Date();
    appointment.cancellationReason = req.body?.reason || '';
    appointment.slotKeys = [];
    await appointment.save();
    await Promise.all([
      createNotification(appointment.patientId, 'appointment', 'Appointment cancelled', 'An appointment has been cancelled.', appointment.id, 'Appointment'),
      createNotification(appointment.doctorId, 'appointment', 'Appointment cancelled', 'An appointment has been cancelled.', appointment.id, 'Appointment'),
    ]);
    res.json({ success: true, appointment });
  } catch (error) { next(error); }
}

export async function rescheduleAppointment(req, res, next) {
  try {
    const appointment = await getOwnedAppointment(req.params.id, req);
    const { appointmentDate, startTime, endTime } = req.body || {};
    if (!appointmentDate || !startTime || !endTime) throw new HttpError(400, 'Date and time are required.', undefined, 'APPOINTMENT_REQUEST_INVALID');
    if (!['pending', 'confirmed'].includes(appointment.status)) {
      throw new HttpError(409, 'Only pending or confirmed appointments can be rescheduled.', undefined, 'APPOINTMENT_STATUS_CONFLICT');
    }
    const date = appointmentDateFromBody(appointmentDate);
    await ensureAppointmentSlot(appointment.doctorId, date, startTime, endTime, appointment._id);
    appointment.appointmentDate = date;
    appointment.startTime = startTime;
    appointment.endTime = endTime;
    appointment.slotKeys = appointmentSlotKeys(startTime, endTime);
    appointment.status = 'pending';
    try {
      await appointment.save();
    } catch (error) {
      if (error?.code === 11000) {
        throw new HttpError(409, 'The doctor already has an appointment at this time.', undefined, 'APPOINTMENT_CONFLICT');
      }
      throw error;
    }
    await createNotification(appointment.patientId, 'appointment', 'Appointment rescheduled', 'Your appointment time has been changed.', appointment.id, 'Appointment');
    res.json({ success: true, appointment });
  } catch (error) { next(error); }
}

function canReadPatientRecord(req, record) {
  if (req.user.role === 'patient') return record.patientId.toString() === req.user.id;
  if (req.user.role === 'doctor') return record.doctorId.toString() === req.user.id;
  return false;
}

export async function listMedicalRecords(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'patient') filter.patientId = req.user.id;
    if (req.user.role === 'doctor') filter.doctorId = req.user.id;
    if (req.query.patientId && req.user.role === 'doctor') {
      filter.patientId = objectId(req.query.patientId, 'patientId');
    }
    const records = await MedicalRecord.find(filter).populate('patientId', 'fullName').populate('doctorId', 'fullName specialization').sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, records });
  } catch (error) { next(error); }
}

export async function getMedicalRecord(req, res, next) {
  try {
    const record = await MedicalRecord.findById(objectId(req.params.id));
    if (!record) throw new HttpError(404, 'Medical record was not found.', undefined, 'MEDICAL_RECORD_NOT_FOUND');
    if (!canReadPatientRecord(req, record)) throw new HttpError(403, 'You cannot access this medical record.', undefined, 'MEDICAL_RECORD_FORBIDDEN');
    res.json({ success: true, record });
  } catch (error) { next(error); }
}

export async function createMedicalRecord(req, res, next) {
  try {
    const { patientId, appointmentId, recordType, title, description, diagnosis, treatmentNotes, attachments } = req.body || {};
    if (!patientId || !recordType || !title) throw new HttpError(400, 'Patient, record type, and title are required.', undefined, 'MEDICAL_RECORD_REQUEST_INVALID');
    await ensurePatientAndDoctor(objectId(patientId, 'patientId'), objectId(req.user.id, 'doctorId'));
    await ensureDoctorPatientAssignment(patientId, req.user.id, appointmentId);
    const record = await MedicalRecord.create({
      patientId: objectId(patientId, 'patientId'),
      doctorId: objectId(req.user.id, 'doctorId'),
      appointmentId: appointmentId ? objectId(appointmentId, 'appointmentId') : undefined,
      recordType, title, description, diagnosis, treatmentNotes, attachments,
    });
    await createNotification(record.patientId, 'medical_record', 'Medical record added', 'A new medical record is available.', record.id, 'MedicalRecord');
    res.status(201).json({ success: true, record });
  } catch (error) { next(error); }
}

export async function updateMedicalRecord(req, res, next) {
  try {
    const record = await MedicalRecord.findById(objectId(req.params.id));
    if (!record) throw new HttpError(404, 'Medical record was not found.', undefined, 'MEDICAL_RECORD_NOT_FOUND');
    if (record.doctorId.toString() !== req.user.id) throw new HttpError(403, 'Only the creating doctor can update this record.', undefined, 'MEDICAL_RECORD_FORBIDDEN');
    const allowed = ['recordType', 'title', 'description', 'diagnosis', 'treatmentNotes', 'attachments', 'isConfidential'];
    for (const key of allowed) if (Object.hasOwn(req.body || {}, key)) record[key] = req.body[key];
    await record.save();
    res.json({ success: true, record });
  } catch (error) { next(error); }
}

function canReadPrescription(req, prescription) {
  if (req.user.role === 'patient') return prescription.patientId.toString() === req.user.id;
  if (req.user.role === 'doctor') return prescription.doctorId.toString() === req.user.id;
  return false;
}

export async function listPrescriptions(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'patient') filter.patientId = req.user.id;
    if (req.user.role === 'doctor') filter.doctorId = req.user.id;
    if (req.query.patientId && req.user.role === 'doctor') {
      filter.patientId = objectId(req.query.patientId, 'patientId');
    }
    const prescriptions = await Prescription.find(filter).populate('patientId', 'fullName').populate('doctorId', 'fullName specialization').sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, prescriptions });
  } catch (error) { next(error); }
}

export async function getPrescription(req, res, next) {
  try {
    const prescription = await Prescription.findById(objectId(req.params.id));
    if (!prescription) throw new HttpError(404, 'Prescription was not found.', undefined, 'PRESCRIPTION_NOT_FOUND');
    if (!canReadPrescription(req, prescription)) throw new HttpError(403, 'You cannot access this prescription.', undefined, 'PRESCRIPTION_FORBIDDEN');
    res.json({ success: true, prescription });
  } catch (error) { next(error); }
}

export async function createPrescription(req, res, next) {
  try {
    const { patientId, appointmentId, medicalRecordId, medications, diagnosis, notes } = req.body || {};
    if (!patientId || !Array.isArray(medications) || medications.length === 0) throw new HttpError(400, 'Patient and at least one medication are required.', undefined, 'PRESCRIPTION_REQUEST_INVALID');
    await ensurePatientAndDoctor(objectId(patientId, 'patientId'), objectId(req.user.id, 'doctorId'));
    await ensureDoctorPatientAssignment(patientId, req.user.id, appointmentId);
    if (medicalRecordId) {
      const record = await MedicalRecord.findOne({
        _id: objectId(medicalRecordId, 'medicalRecordId'),
        patientId,
        doctorId: req.user.id,
      }).select('_id');
      if (!record) throw new HttpError(400, 'The medical record does not belong to this patient and doctor.', 'medicalRecordId', 'PRESCRIPTION_REQUEST_INVALID');
    }
    const prescription = await Prescription.create({
      patientId: objectId(patientId, 'patientId'),
      doctorId: objectId(req.user.id, 'doctorId'),
      appointmentId: appointmentId ? objectId(appointmentId, 'appointmentId') : undefined,
      medicalRecordId: medicalRecordId ? objectId(medicalRecordId, 'medicalRecordId') : undefined,
      medications, diagnosis, notes,
    });
    await createNotification(prescription.patientId, 'prescription', 'Prescription added', 'A new prescription is available.', prescription.id, 'Prescription');
    res.status(201).json({ success: true, prescription });
  } catch (error) { next(error); }
}

export async function updatePrescription(req, res, next) {
  try {
    const prescription = await Prescription.findById(objectId(req.params.id));
    if (!prescription) throw new HttpError(404, 'Prescription was not found.', undefined, 'PRESCRIPTION_NOT_FOUND');
    if (prescription.doctorId.toString() !== req.user.id) throw new HttpError(403, 'Only the creating doctor can update this prescription.', undefined, 'PRESCRIPTION_FORBIDDEN');
    for (const key of ['medications', 'diagnosis', 'notes', 'isActive']) if (Object.hasOwn(req.body || {}, key)) prescription[key] = req.body[key];
    await prescription.save();
    res.json({ success: true, prescription });
  } catch (error) { next(error); }
}

export async function listNotifications(req, res, next) {
  try {
    const filter = { userId: req.user.id };
    if (req.query.unread === 'true') filter.isRead = false;
    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, notifications });
  } catch (error) { next(error); }
}

export async function getUnreadNotificationCount(req, res, next) {
  try {
    const count = await Notification.countDocuments({ userId: req.user.id, isRead: false });
    res.json({ success: true, count });
  } catch (error) { next(error); }
}

export async function markNotificationRead(req, res, next) {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: objectId(req.params.id), userId: req.user.id },
      { $set: { isRead: true } },
      { new: true },
    );
    if (!notification) throw new HttpError(404, 'Notification was not found.', undefined, 'NOTIFICATION_NOT_FOUND');
    res.json({ success: true, notification });
  } catch (error) { next(error); }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany({ userId: req.user.id, isRead: false }, { $set: { isRead: true } });
    res.json({ success: true, message: 'Notifications marked as read.' });
  } catch (error) { next(error); }
}

export async function deleteNotification(req, res, next) {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: objectId(req.params.id),
      userId: req.user.id,
    });
    if (!notification) throw new HttpError(404, 'Notification was not found.', undefined, 'NOTIFICATION_NOT_FOUND');
    res.status(204).end();
  } catch (error) { next(error); }
}
