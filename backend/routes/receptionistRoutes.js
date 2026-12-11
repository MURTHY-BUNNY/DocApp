import { Router } from 'express';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';
import { getReceptionistDashboard } from '../controllers/dashboardController.js';
import User from '../models/User.js';
import { resolveRegistrationCatalogValue } from '../utils/registrationCatalog.js';
import HttpError from '../utils/HttpError.js';

const router = Router();

router.get('/dashboard', authenticateToken, authorizeRoles('receptionist'), authorizeStaffApproval(), getReceptionistDashboard);

router.get('/me', authenticateToken, authorizeRoles('receptionist'), authorizeStaffApproval(), async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('fullName email mobile role employeeId department departmentId hospitalName shiftTiming approvalStatus accountStatus').populate('departmentId', 'name isActive');
    if (!user) throw new HttpError(404, 'Receptionist profile was not found.', undefined, 'RECEPTIONIST_NOT_FOUND');
    res.json({ success: true, receptionist: user });
  } catch (error) { next(error); }
});

router.put('/me', authenticateToken, authorizeRoles('receptionist'), authorizeStaffApproval(), async (req, res, next) => {
  try {
    const allowed = ['fullName', 'department', 'shiftTiming'];
    const body = req.body || {};
    if (Object.keys(body).length === 0 || Object.keys(body).some(key => !allowed.includes(key))) {
      throw new HttpError(400, 'Only name, department, and shift timing can be updated.', undefined, 'RECEPTIONIST_REQUEST_INVALID');
    }
    if (Object.hasOwn(body, 'fullName')
      && (typeof body.fullName !== 'string' || body.fullName.trim().length < 2 || body.fullName.trim().length > 120)) {
      throw new HttpError(400, 'Full name must be between 2 and 120 characters.', 'fullName', 'RECEPTIONIST_REQUEST_INVALID');
    }
    let department;
    if (Object.hasOwn(body, 'department')) {
      try {
        department = await resolveRegistrationCatalogValue('department', body.department);
      } catch (error) {
        if (error.code === 'REGISTRATION_CATALOG_INVALID') {
          throw new HttpError(400, 'Select an active department.', 'department', 'RECEPTIONIST_REQUEST_INVALID');
        }
        throw error;
      }
    }
    if (Object.hasOwn(body, 'shiftTiming')
      && !['Morning', 'Afternoon', 'Night', 'Rotating'].includes(body.shiftTiming)) {
      throw new HttpError(400, 'Select a valid shift timing.', 'shiftTiming', 'RECEPTIONIST_REQUEST_INVALID');
    }
    const user = await User.findById(req.user.id).select('fullName email mobile role employeeId department departmentId hospitalName shiftTiming approvalStatus accountStatus');
    if (!user) throw new HttpError(404, 'Receptionist profile was not found.', undefined, 'RECEPTIONIST_NOT_FOUND');
    const updatedFields = { ...body };
    if (department) {
      updatedFields.department = department.name;
      updatedFields.departmentId = department.id;
    }
    Object.assign(user, updatedFields);
    await user.save();
    await user.populate('departmentId', 'name isActive');
    res.json({ success: true, receptionist: user });
  } catch (error) { next(error); }
});

export default router;
