import { Router } from 'express';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';
import { getPatientDashboard } from '../controllers/dashboardController.js';
import Appointment from '../models/Appointment.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';

const router = Router();

router.get('/dashboard', authenticateToken, authorizeRoles('patient'), getPatientDashboard);

router.get('/me', authenticateToken, authorizeRoles('patient'), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id)
      .select('fullName email mobile role dateOfBirth gender accountStatus');
    if (!user) throw new HttpError(404, 'Patient profile was not found.', undefined, 'PATIENT_NOT_FOUND');
    res.json({ success: true, patient: user });
  } catch (error) { next(error); }
});

router.put('/me', authenticateToken, authorizeRoles('patient'), async (req, res, next) => {
  try {
    const allowed = ['fullName', 'dateOfBirth', 'gender'];
    const body = req.body || {};
    if (Object.keys(body).some(key => !allowed.includes(key))) {
      throw new HttpError(400, 'Only name, date of birth, and gender can be updated.', undefined, 'PATIENT_REQUEST_INVALID');
    }
    const updates = { ...body };
    if (Object.hasOwn(updates, 'fullName')
      && (typeof updates.fullName !== 'string' || updates.fullName.trim().length < 2 || updates.fullName.trim().length > 120)) {
      throw new HttpError(400, 'Full name must be between 2 and 120 characters.', 'fullName', 'PATIENT_REQUEST_INVALID');
    }
    if (Object.hasOwn(updates, 'dateOfBirth')) {
      const date = typeof updates.dateOfBirth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updates.dateOfBirth)
        ? new Date(`${updates.dateOfBirth}T00:00:00.000Z`)
        : new Date(Number.NaN);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== updates.dateOfBirth || date >= new Date()) {
        throw new HttpError(400, 'Date of birth must be a valid date in the past.', 'dateOfBirth', 'PATIENT_REQUEST_INVALID');
      }
      updates.dateOfBirth = date;
    }
    if (Object.hasOwn(updates, 'gender')
      && !['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'].includes(updates.gender)) {
      throw new HttpError(400, 'Select a valid gender.', 'gender', 'PATIENT_REQUEST_INVALID');
    }
    if (Object.keys(updates).length === 0) {
      throw new HttpError(400, 'Provide at least one profile field to update.', undefined, 'PATIENT_REQUEST_INVALID');
    }
    const user = await User.findById(req.user.id);
    if (!user) throw new HttpError(404, 'Patient profile was not found.', undefined, 'PATIENT_NOT_FOUND');
    Object.assign(user, updates);
    await user.save();
    res.json({ success: true, patient: user });
  } catch (error) { next(error); }
});

router.get('/', authenticateToken, authorizeRoles('doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = String(req.query.search || '').trim();
    let doctorIds = [req.user.id];
    if (req.user.role === 'receptionist') {
      const receptionist = await User.findById(req.user.id).select('hospitalName');
      doctorIds = receptionist?.hospitalName
        ? await User.distinct('_id', {
          role: 'doctor',
          hospitalName: receptionist.hospitalName,
          approvalStatus: 'approved',
          accountStatus: 'active',
        })
        : [];
    }
    const patientIds = await Appointment.distinct('patientId', { doctorId: { $in: doctorIds } });
    const filter = { _id: { $in: patientIds }, role: 'patient', accountStatus: 'active' };
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { fullName: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
        { mobile: { $regex: escaped, $options: 'i' } },
      ];
    }
    const [patients, total] = await Promise.all([
      User.find(filter).select('fullName email mobile dateOfBirth gender accountStatus').sort({ fullName: 1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, patients, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

export default router;
