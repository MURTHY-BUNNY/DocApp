import { Router } from 'express';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';

const router = Router();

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
    const allowed = ['fullName', 'mobile', 'dateOfBirth', 'gender'];
    const updates = Object.fromEntries(Object.entries(req.body || {}).filter(([key]) => allowed.includes(key)));
    if (req.body?.email || req.body?.role || req.body?.passwordHash) {
      throw new HttpError(400, 'Email, role, and password cannot be changed from this endpoint.', undefined, 'PATIENT_REQUEST_INVALID');
    }
    const user = await User.findById(req.user.id).select('+passwordHash');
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
    const filter = { role: 'patient', accountStatus: 'active' };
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
