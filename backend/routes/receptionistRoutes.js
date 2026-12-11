import { Router } from 'express';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';

const router = Router();

router.get('/me', authenticateToken, authorizeRoles('receptionist'), authorizeStaffApproval(), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('fullName email mobile role employeeId department hospitalName shiftTiming approvalStatus accountStatus');
    if (!user) throw new HttpError(404, 'Receptionist profile was not found.', undefined, 'RECEPTIONIST_NOT_FOUND');
    res.json({ success: true, receptionist: user });
  } catch (error) { next(error); }
});

router.put('/me', authenticateToken, authorizeRoles('receptionist'), authorizeStaffApproval(), async (req, res, next) => {
  try {
    const allowed = ['fullName', 'department', 'hospitalName', 'shiftTiming'];
    const user = await User.findById(req.user.id).select('fullName email mobile role employeeId department hospitalName shiftTiming approvalStatus accountStatus');
    if (!user) throw new HttpError(404, 'Receptionist profile was not found.', undefined, 'RECEPTIONIST_NOT_FOUND');
    for (const key of allowed) {
      if (Object.hasOwn(req.body || {}, key)) user[key] = req.body[key];
    }
    await user.save();
    res.json({ success: true, receptionist: user });
  } catch (error) { next(error); }
});

export default router;
