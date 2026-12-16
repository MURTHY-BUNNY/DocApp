import mongoose from 'mongoose';
import AdminAuditLog from '../models/AdminAuditLog.js';
import Appointment from '../models/Appointment.js';
import Department from '../models/Department.js';
import DoctorProfile from '../models/DoctorProfile.js';
import Specialization from '../models/Specialization.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';

const APPOINTMENT_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
const STAFF_FIELDS = 'fullName email mobile role accountStatus approvalStatus approvalReviewedBy approvalReviewedAt approvalRejectionReason accountStatusChangedBy accountStatusChangedAt accountStatusReason createdAt registrationNumber specialization specializationId qualifications experience hospitalName employeeId department departmentId shiftTiming';

function objectId(value, field = 'id') {
  if (!mongoose.isValidObjectId(value)) {
    throw new HttpError(400, `The ${field} is invalid.`, field, 'INVALID_ID');
  }
  return new mongoose.Types.ObjectId(value);
}

function pagination(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'Page must be positive and limit must be between 1 and 100.', undefined, 'PAGINATION_INVALID');
  }
  return { page, limit, skip: (page - 1) * limit };
}

function paginationResult(page, limit, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function searchRegex(value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > 100) {
    throw new HttpError(400, 'Search must be a string of at most 100 characters.', 'search', 'FILTER_INVALID');
  }
  const term = value.trim();
  return term ? new RegExp(escapeRegex(term), 'i') : undefined;
}

function requireReason(value, label = 'A reason') {
  if (typeof value !== 'string' || value.trim().length < 3 || value.trim().length > 1000) {
    throw new HttpError(400, `${label} of 3 to 1000 characters is required.`, 'reason', 'REASON_REQUIRED');
  }
  return value.trim();
}

async function auditedMutation(req, details, operation) {
  const result = await operation();
  await AdminAuditLog.create({
    adminId: objectId(req.user.id),
    action: details.action,
    targetType: details.targetType,
    targetId: details.targetId,
    changes: result?.changes || details.changes || {},
    reason: details.reason || '',
  });
  return result;
}

function validateStaffForApproval(user) {
  const commonValid = user.fullName?.trim() && user.email?.trim() && user.mobile?.trim() && user.hospitalName?.trim();
  const roleValid = user.role === 'doctor'
    ? user.registrationNumber?.trim() && user.specialization?.trim() && user.qualifications?.trim()
      && Number.isFinite(user.experience) && user.experience >= 0
    : user.employeeId?.trim() && user.department?.trim() && user.shiftTiming?.trim();
  if (!commonValid || !roleValid || user.accountStatus !== 'active') {
    throw new HttpError(409, 'The account is missing required registration details or is inactive.', undefined, 'STAFF_ACCOUNT_INCOMPLETE');
  }
}

function staffFilter(role, query) {
  const filter = { role };
  if (query.approvalStatus) {
    if (!['pending', 'approved', 'rejected'].includes(query.approvalStatus)) {
      throw new HttpError(400, 'Approval status is invalid.', 'approvalStatus', 'FILTER_INVALID');
    }
    filter.approvalStatus = query.approvalStatus;
  }
  if (query.accountStatus) {
    if (!['active', 'suspended'].includes(query.accountStatus)) {
      throw new HttpError(400, 'Account status is invalid.', 'accountStatus', 'FILTER_INVALID');
    }
    filter.accountStatus = query.accountStatus;
  }
  const regex = searchRegex(query.search);
  if (regex) {
    filter.$or = [
      { fullName: regex },
      { email: regex },
      { mobile: regex },
      ...(role === 'doctor' ? [{ registrationNumber: regex }, { specialization: regex }] : [{ employeeId: regex }, { department: regex }]),
    ];
  }
  if (role === 'doctor' && query.specializationId) {
    filter.specializationId = objectId(query.specializationId, 'specializationId');
  } else if (role === 'doctor' && query.specialization) {
    filter.specialization = new RegExp(`^${escapeRegex(query.specialization.trim())}$`, 'i');
  }
  return filter;
}

async function listStaff(req, res, next, role) {
  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = staffFilter(role, req.query);
    const [users, total] = await Promise.all([
      User.find(filter).select(STAFF_FIELDS).populate('specializationId', 'name isActive').populate('departmentId', 'name isActive')
        .sort({ createdAt: -1, _id: 1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);
    res.json({
      success: true,
      users,
      pagination: paginationResult(page, limit, total),
    });
  } catch (error) {
    next(error);
  }
}

export async function listDoctors(req, res, next) {
  await listStaff(req, res, next, 'doctor');
}

export async function listReceptionists(req, res, next) {
  await listStaff(req, res, next, 'receptionist');
}

async function getStaffById(req, res, next, role) {
  try {
    const user = await User.findOne({ _id: objectId(req.params.id), role }).select(STAFF_FIELDS)
      .populate('specializationId', 'name isActive').populate('departmentId', 'name isActive');
    if (!user) throw new HttpError(404, 'Staff member was not found.', undefined, 'STAFF_NOT_FOUND');
    res.json({ success: true, user });
  } catch (error) {
    next(error);
  }
}

export async function getDoctor(req, res, next) {
  try {
    const user = await User.findOne({ _id: objectId(req.params.id), role: 'doctor' }).select(STAFF_FIELDS)
      .populate('specializationId', 'name isActive');
    if (!user) throw new HttpError(404, 'Doctor was not found.', undefined, 'DOCTOR_NOT_FOUND');
    const doctorProfile = await DoctorProfile.findOne({ userId: user._id })
      .select('consultationFee about profileImage profilePhotoFileId profilePhotoMimeType profilePhotoSize languages clinicAddress consultationType availability createdAt');
    const doctorProfileDto = doctorProfile ? doctorProfile.toObject() : null;
    if (doctorProfileDto?.profilePhotoFileId) {
      doctorProfileDto.profileImage = `/api/doctors/photo/${doctorProfileDto._id.toString()}`;
    }
    res.json({ success: true, user, doctorProfile: doctorProfileDto });
  } catch (error) {
    next(error);
  }
}

export async function deleteDoctorProfile(req, res, next) {
  try {
    const id = objectId(req.params.id);

    const result = await auditedMutation(req, {
      action: 'doctor.profile.delete',
      targetType: 'user',
      targetId: id,
    }, async () => {
      const doctor = await User.findOne({ _id: id, role: 'doctor' });
      if (!doctor) {
        throw new HttpError(404, 'Doctor was not found.', undefined, 'DOCTOR_NOT_FOUND');
      }

      const profile = await DoctorProfile.findOne({ userId: doctor._id });
      if (!profile) {
        throw new HttpError(404, 'Doctor profile was not found.', undefined, 'DOCTOR_PROFILE_NOT_FOUND');
      }

      await DoctorProfile.deleteOne({ _id: profile._id, userId: doctor._id });

      return {
        changes: {
          deletedProfileId: profile._id,
          userId: doctor._id,
          userAccountPreserved: true,
        },
      };
    });

    res.json({
      success: true,
      message: 'Doctor profile deleted successfully.',
      userId: id,
      deletedProfileId: result.changes.deletedProfileId,
    });
  } catch (error) {
    next(error);
  }
}

export async function getReceptionist(req, res, next) {
  await getStaffById(req, res, next, 'receptionist');
}

async function changeStaffStatus(req, res, next, role, action) {
  try {
    const id = objectId(req.params.id);
    const reason = action === 'approve' ? '' : requireReason(req.body?.reason, action === 'reject' ? 'A rejection reason' : 'A reason');
    const updated = await auditedMutation(req, {
      action: `${role}.${action}`,
      targetType: 'user',
      targetId: id,
      reason,
    }, async () => {
      const current = await User.findOne({ _id: id, role });
      if (!current) throw new HttpError(404, 'Staff member was not found.', undefined, 'STAFF_NOT_FOUND');
      const previous = { approvalStatus: current.approvalStatus, accountStatus: current.accountStatus };
      const filter = { _id: id, role };
      const update = { $set: {} };
      const reviewedAt = new Date();
      if (action === 'approve') {
        if (current.approvalStatus !== 'pending') {
          throw new HttpError(409, 'Only pending staff accounts can be approved.', undefined, 'STAFF_TRANSITION_INVALID');
        }
        validateStaffForApproval(current);
        filter.approvalStatus = 'pending';
        filter.accountStatus = 'active';
        update.$set = {
          approvalStatus: 'approved',
          approvalReviewedBy: objectId(req.user.id),
          approvalReviewedAt: reviewedAt,
        };
        update.$unset = { approvalRejectionReason: 1 };
      } else if (action === 'reject') {
        if (current.approvalStatus !== 'pending') {
          throw new HttpError(409, 'Only pending staff accounts can be rejected.', undefined, 'STAFF_TRANSITION_INVALID');
        }
        filter.approvalStatus = 'pending';
        update.$set = {
          approvalStatus: 'rejected',
          approvalRejectionReason: reason,
          approvalReviewedBy: objectId(req.user.id),
          approvalReviewedAt: reviewedAt,
        };
      } else if (action === 'suspend') {
        if (current.approvalStatus !== 'approved' || current.accountStatus !== 'active') {
          throw new HttpError(409, 'Only active, approved staff accounts can be suspended.', undefined, 'STAFF_TRANSITION_INVALID');
        }
        filter.approvalStatus = 'approved';
        filter.accountStatus = 'active';
        update.$set = {
          accountStatus: 'suspended',
          accountStatusChangedBy: objectId(req.user.id),
          accountStatusChangedAt: reviewedAt,
          accountStatusReason: reason,
        };
        update.$inc = { authVersion: 1 };
      } else if (action === 'reactivate') {
        if (current.approvalStatus !== 'approved' || current.accountStatus !== 'suspended') {
          throw new HttpError(409, 'Only suspended, approved staff accounts can be reactivated.', undefined, 'STAFF_TRANSITION_INVALID');
        }
        filter.approvalStatus = 'approved';
        filter.accountStatus = 'suspended';
        update.$set = {
          accountStatus: 'active',
          accountStatusChangedBy: objectId(req.user.id),
          accountStatusChangedAt: reviewedAt,
          accountStatusReason: reason,
        };
        update.$inc = { authVersion: 1 };
      }

      const user = await User.findOneAndUpdate(filter, update, { returnDocument: 'after', runValidators: true });
      if (!user) {
        throw new HttpError(409, 'The staff account changed before this action could be applied.', undefined, 'STAFF_TRANSITION_INVALID');
      }
      if (role === 'doctor' && action === 'approve') {
        await DoctorProfile.findOneAndUpdate(
          { userId: user._id },
          { $setOnInsert: { userId: user._id } },
          { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
        );
      }
      return {
        user,
        changes: {
          previous,
          current: { approvalStatus: user.approvalStatus, accountStatus: user.accountStatus },
        },
      };
    });
    const { user } = updated;
    res.json({ success: true, user });
  } catch (error) {
    next(error);
  }
}

export const approveDoctor = (req, res, next) => changeStaffStatus(req, res, next, 'doctor', 'approve');
export const rejectDoctor = (req, res, next) => changeStaffStatus(req, res, next, 'doctor', 'reject');
export const suspendDoctor = (req, res, next) => changeStaffStatus(req, res, next, 'doctor', 'suspend');
export const reactivateDoctor = (req, res, next) => changeStaffStatus(req, res, next, 'doctor', 'reactivate');
export const approveReceptionist = (req, res, next) => changeStaffStatus(req, res, next, 'receptionist', 'approve');
export const rejectReceptionist = (req, res, next) => changeStaffStatus(req, res, next, 'receptionist', 'reject');
export const suspendReceptionist = (req, res, next) => changeStaffStatus(req, res, next, 'receptionist', 'suspend');
export const reactivateReceptionist = (req, res, next) => changeStaffStatus(req, res, next, 'receptionist', 'reactivate');

export async function assignDoctorSpecialization(req, res, next) {
  try {
    const doctorId = objectId(req.params.id);
    const specializationId = objectId(req.body?.specializationId, 'specializationId');
    const updated = await auditedMutation(req, {
      action: 'doctor.specialization.assign',
      targetType: 'user',
      targetId: doctorId,
    }, async () => {
      const [doctor, specialization] = await Promise.all([
        User.findOne({ _id: doctorId, role: 'doctor' }),
        Specialization.findOne({ _id: specializationId, isActive: true }),
      ]);
      if (!doctor) throw new HttpError(404, 'Doctor was not found.', undefined, 'DOCTOR_NOT_FOUND');
      if (!specialization) throw new HttpError(404, 'Active specialization was not found.', undefined, 'SPECIALIZATION_NOT_FOUND');
      const previous = { specializationId: doctor.specializationId, specialization: doctor.specialization };
      doctor.specializationId = specialization._id;
      doctor.specialization = specialization.name;
      await doctor.save();
      return { user: doctor, changes: { previous, current: { specializationId, specialization: specialization.name } } };
    });
    res.json({ success: true, user: updated.user });
  } catch (error) {
    next(error);
  }
}

function patientFilter(query) {
  const filter = { role: 'patient' };
  if (query.accountStatus) {
    if (!['active', 'suspended'].includes(query.accountStatus)) {
      throw new HttpError(400, 'Account status is invalid.', 'accountStatus', 'FILTER_INVALID');
    }
    filter.accountStatus = query.accountStatus;
  }
  const regex = searchRegex(query.search);
  if (regex) filter.$or = [{ fullName: regex }, { email: regex }, { mobile: regex }];
  return filter;
}

export async function listPatients(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = patientFilter(req.query);
    const [users, total] = await Promise.all([
      User.find(filter).select('fullName email mobile accountStatus createdAt').sort({ createdAt: -1, _id: 1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, users, pagination: paginationResult(page, limit, total) });
  } catch (error) {
    next(error);
  }
}

export async function getPatient(req, res, next) {
  try {
    const id = objectId(req.params.id);
    const patient = await User.findOne({ _id: id, role: 'patient' })
      .select('fullName email mobile accountStatus accountStatusReason accountStatusChangedAt createdAt');
    if (!patient) throw new HttpError(404, 'Patient was not found.', undefined, 'PATIENT_NOT_FOUND');
    const [appointmentSummary] = await Appointment.aggregate([
      { $match: { patientId: id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
          lastAppointmentDate: { $max: '$appointmentDate' },
        },
      },
    ]);
    res.json({
      success: true,
      patient,
      appointmentSummary: appointmentSummary || { total: 0, completed: 0, cancelled: 0, lastAppointmentDate: null },
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePatientStatus(req, res, next) {
  try {
    const id = objectId(req.params.id);
    const status = req.body?.status;
    if (!['active', 'suspended'].includes(status)) {
      throw new HttpError(400, 'Status must be active or suspended.', 'status', 'PATIENT_STATUS_INVALID');
    }
    const reason = requireReason(req.body?.reason);
    const result = await auditedMutation(req, {
      action: `patient.${status}`,
      targetType: 'user',
      targetId: id,
      reason,
    }, async () => {
      const current = await User.findOne({ _id: id, role: 'patient' }).select('accountStatus');
      if (!current) throw new HttpError(404, 'Patient was not found.', undefined, 'PATIENT_NOT_FOUND');
      if (current.accountStatus === status) {
        throw new HttpError(409, `The patient account is already ${status}.`, undefined, 'PATIENT_STATUS_UNCHANGED');
      }
      const previousStatus = current.accountStatus;
      const patient = await User.findOneAndUpdate({
        _id: id,
        role: 'patient',
        accountStatus: previousStatus,
      }, {
        $set: {
          accountStatus: status,
          accountStatusChangedBy: objectId(req.user.id),
          accountStatusChangedAt: new Date(),
          accountStatusReason: reason,
        },
        $inc: { authVersion: 1 },
      }, { returnDocument: 'after', runValidators: true });
      if (!patient) {
        throw new HttpError(409, 'The patient account changed before this action could be applied.', undefined, 'PATIENT_STATUS_UNCHANGED');
      }
      return { patient, changes: { previousStatus, currentStatus: status } };
    });
    res.json({ success: true, patient: result.patient });
  } catch (error) {
    next(error);
  }
}

function parseDateFilter(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${field} must use YYYY-MM-DD format.`, field, 'DATE_FILTER_INVALID');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${field} is not a valid date.`, field, 'DATE_FILTER_INVALID');
  }
  return date;
}

async function appointmentFilter(query) {
  const filter = {};
  if (query.status) {
    if (!APPOINTMENT_STATUSES.includes(query.status)) {
      throw new HttpError(400, 'Appointment status is invalid.', 'status', 'FILTER_INVALID');
    }
    filter.status = query.status;
  }
  if (query.patientId) filter.patientId = objectId(query.patientId, 'patientId');
  if (query.doctorId) filter.doctorId = objectId(query.doctorId, 'doctorId');
  const from = parseDateFilter(query.dateFrom, 'dateFrom');
  const to = parseDateFilter(query.dateTo, 'dateTo');
  if (from && to && from > to) throw new HttpError(400, 'dateFrom must not be after dateTo.', 'dateFrom', 'DATE_FILTER_INVALID');
  if (from || to) {
    filter.appointmentDate = {};
    if (from) filter.appointmentDate.$gte = from;
    if (to) {
      const end = new Date(to);
      end.setUTCDate(end.getUTCDate() + 1);
      filter.appointmentDate.$lt = end;
    }
  }
  const regex = searchRegex(query.search);
  if (regex) {
    const users = await User.find({
      role: { $in: ['patient', 'doctor'] },
      $or: [{ fullName: regex }, { email: regex }, { mobile: regex }],
    }).select('_id role');
    const patientIds = users.filter(user => user.role === 'patient').map(user => user._id);
    const doctorIds = users.filter(user => user.role === 'doctor').map(user => user._id);
    filter.$or = [
      { reason: regex },
      ...(patientIds.length ? [{ patientId: { $in: patientIds } }] : []),
      ...(doctorIds.length ? [{ doctorId: { $in: doctorIds } }] : []),
    ];
  }
  return filter;
}

export async function listAppointments(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = await appointmentFilter(req.query);
    const [appointments, total] = await Promise.all([
      Appointment.find(filter).select('-notes').populate('patientId', 'fullName email mobile')
        .populate('doctorId', 'fullName email specialization').sort({ appointmentDate: -1, startTime: -1 }).skip(skip).limit(limit),
      Appointment.countDocuments(filter),
    ]);
    res.json({ success: true, appointments, pagination: paginationResult(page, limit, total) });
  } catch (error) {
    next(error);
  }
}

export async function getAppointment(req, res, next) {
  try {
    const appointment = await Appointment.findById(objectId(req.params.id)).select('-notes')
      .populate('patientId', 'fullName email mobile')
      .populate('doctorId', 'fullName email specialization qualifications')
      .populate('administrativeHistory.adminId', 'fullName email');
    if (!appointment) throw new HttpError(404, 'Appointment was not found.', undefined, 'APPOINTMENT_NOT_FOUND');
    res.json({ success: true, appointment });
  } catch (error) {
    next(error);
  }
}

export async function cancelAppointment(req, res, next) {
  try {
    const id = objectId(req.params.id);
    const reason = requireReason(req.body?.reason);
    const appointment = await auditedMutation(req, {
      action: 'appointment.cancel',
      targetType: 'appointment',
      targetId: id,
      reason,
    }, async () => {
      const current = await Appointment.findById(id).select('status');
      if (!current) throw new HttpError(404, 'Appointment was not found.', undefined, 'APPOINTMENT_NOT_FOUND');
      if (!['pending', 'confirmed'].includes(current.status)) {
        throw new HttpError(409, 'Only pending or confirmed appointments can be cancelled.', undefined, 'APPOINTMENT_TRANSITION_INVALID');
      }
      const previousStatus = current.status;
      const appointment = await Appointment.findOneAndUpdate({
        _id: id,
        status: previousStatus,
      }, {
        $set: {
          status: 'cancelled',
          cancelledBy: objectId(req.user.id),
          cancelledAt: new Date(),
          cancellationReason: reason,
          slotKeys: [],
        },
        $push: {
          administrativeHistory: {
            adminId: objectId(req.user.id),
            action: 'cancel',
            reason,
            previousStatus,
            newStatus: 'cancelled',
          },
        },
      }, { returnDocument: 'after', runValidators: true });
      if (!appointment) {
        throw new HttpError(409, 'The appointment changed before it could be cancelled.', undefined, 'APPOINTMENT_TRANSITION_INVALID');
      }
      return {
        appointment,
        changes: { previousStatus, currentStatus: 'cancelled' },
      };
    });
    res.json({ success: true, appointment: appointment.appointment });
  } catch (error) {
    next(error);
  }
}

function masterDataKey(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function validateMasterDataBody(body, { creating = false, status = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be an object.', undefined, 'MASTER_DATA_INVALID');
  }
  const allowed = status ? ['isActive'] : creating ? ['name', 'description'] : ['name', 'description'];
  const keys = Object.keys(body);
  if (keys.some(key => !allowed.includes(key)) || keys.length === 0) {
    throw new HttpError(400, 'Only name, description, or status fields may be changed.', undefined, 'MASTER_DATA_INVALID');
  }
  const fields = {};
  if (Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) {
      throw new HttpError(400, 'Name must be between 2 and 100 characters.', 'name', 'MASTER_DATA_INVALID');
    }
    fields.name = body.name.trim();
    fields.key = masterDataKey(fields.name);
    if (!fields.key) throw new HttpError(400, 'Name must contain letters or numbers.', 'name', 'MASTER_DATA_INVALID');
  }
  if (Object.hasOwn(body, 'description')) {
    if (typeof body.description !== 'string' || body.description.length > 500) {
      throw new HttpError(400, 'Description must be at most 500 characters.', 'description', 'MASTER_DATA_INVALID');
    }
    fields.description = body.description.trim();
  }
  if (status) {
    if (typeof body.isActive !== 'boolean') throw new HttpError(400, 'isActive must be a boolean.', 'isActive', 'MASTER_DATA_INVALID');
    fields.isActive = body.isActive;
  }
  return fields;
}

async function listMasterData(req, res, next, Model) {
  try {
    const filter = {};
    if (req.query.isActive !== undefined) {
      if (!['true', 'false'].includes(req.query.isActive)) throw new HttpError(400, 'isActive must be true or false.', 'isActive', 'FILTER_INVALID');
      filter.isActive = req.query.isActive === 'true';
    }
    const items = await Model.find(filter).sort({ name: 1 });
    res.json({ success: true, items });
  } catch (error) {
    next(error);
  }
}

async function createMasterData(req, res, next, Model, targetType) {
  try {
    const fields = validateMasterDataBody(req.body, { creating: true });
    const id = new mongoose.Types.ObjectId();
    const item = await auditedMutation(req, {
      action: `${targetType}.create`,
      targetType,
      targetId: id,
      changes: fields,
    }, async () => {
      const created = await Model.create({
        _id: id,
        ...fields,
        createdBy: objectId(req.user.id),
        updatedBy: objectId(req.user.id),
      });
      return created;
    });
    res.status(201).json({ success: true, item });
  } catch (error) {
    if (error?.code === 11000) {
      next(new HttpError(409, 'An item with that name already exists.', 'name', 'MASTER_DATA_DUPLICATE'));
      return;
    }
    next(error);
  }
}

async function updateMasterData(req, res, next, Model, targetType, statusOnly = false) {
  try {
    const id = objectId(req.params.id);
    const fields = validateMasterDataBody(req.body, { status: statusOnly });
    const updated = await auditedMutation(req, {
      action: statusOnly ? `${targetType}.status` : `${targetType}.update`,
      targetType,
      targetId: id,
      changes: fields,
    }, async () => {
      const item = await Model.findById(id);
      if (!item) throw new HttpError(404, `${targetType} was not found.`, undefined, 'MASTER_DATA_NOT_FOUND');
      const previous = { name: item.name, description: item.description, isActive: item.isActive };
      Object.assign(item, fields, { updatedBy: objectId(req.user.id) });
      await item.save();
      if (fields.name && fields.name !== previous.name && targetType === 'specialization') {
        await User.updateMany(
          { role: 'doctor', specializationId: id },
          { $set: { specialization: item.name } },
          { runValidators: true },
        );
      }
      if (fields.name && fields.name !== previous.name && targetType === 'department') {
        await User.updateMany(
          { role: 'receptionist', departmentId: id },
          { $set: { department: item.name } },
          { runValidators: true },
        );
      }
      return { item, changes: { previous, current: { name: item.name, description: item.description, isActive: item.isActive } } };
    });
    res.json({ success: true, item: updated.item });
  } catch (error) {
    if (error?.code === 11000) {
      next(new HttpError(409, 'An item with that name already exists.', 'name', 'MASTER_DATA_DUPLICATE'));
      return;
    }
    next(error);
  }
}

export const listSpecializations = (req, res, next) => listMasterData(req, res, next, Specialization);
export const createSpecialization = (req, res, next) => createMasterData(req, res, next, Specialization, 'specialization');
export const updateSpecialization = (req, res, next) => updateMasterData(req, res, next, Specialization, 'specialization');
export const updateSpecializationStatus = (req, res, next) => updateMasterData(req, res, next, Specialization, 'specialization', true);
export const listDepartments = (req, res, next) => listMasterData(req, res, next, Department);
export const createDepartment = (req, res, next) => createMasterData(req, res, next, Department, 'department');
export const updateDepartment = (req, res, next) => updateMasterData(req, res, next, Department, 'department');
export const updateDepartmentStatus = (req, res, next) => updateMasterData(req, res, next, Department, 'department', true);

export async function listAuditLogs(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = {};
    if (req.query.targetType) {
      if (!['user', 'appointment', 'specialization', 'department'].includes(req.query.targetType)) {
        throw new HttpError(400, 'Target type is invalid.', 'targetType', 'FILTER_INVALID');
      }
      filter.targetType = req.query.targetType;
    }
    if (req.query.action) filter.action = searchRegex(req.query.action);
    const [logs, total] = await Promise.all([
      AdminAuditLog.find(filter).populate('adminId', 'fullName email').sort({ createdAt: -1 }).skip(skip).limit(limit),
      AdminAuditLog.countDocuments(filter),
    ]);
    res.json({ success: true, logs, pagination: paginationResult(page, limit, total) });
  } catch (error) {
    next(error);
  }
}
