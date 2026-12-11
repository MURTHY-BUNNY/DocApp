import { Router } from 'express';
import {
  createDoctorProfile,
  getDoctorById,
  getMyProfile,
  listDoctors,
  updateMyProfile,
  validateDirectoryFilters,
} from '../controllers/doctorController.js';
import {
  doctorDirectoryQueryValidation,
  doctorIdValidation,
  doctorProfileFieldsValidation,
  sendDoctorValidationErrors,
  validateDoctorDirectoryQuery,
  validateDoctorDirectoryRanges,
  validateProfileBody,
} from '../middleware/doctorValidation.js';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';

const router = Router();

router.post(
  '/profile',
  authenticateToken,
  authorizeRoles('doctor'),
  authorizeStaffApproval({ requireApproval: true }),
  validateProfileBody({ requireFee: true }),
  doctorProfileFieldsValidation,
  sendDoctorValidationErrors,
  createDoctorProfile,
);
router.get(
  '/',
  validateDoctorDirectoryQuery,
  doctorDirectoryQueryValidation,
  validateDoctorDirectoryRanges,
  validateDirectoryFilters,
  listDoctors,
);
router.get('/me', authenticateToken, authorizeRoles('doctor'), authorizeStaffApproval(), getMyProfile);
router.put(
  '/me',
  authenticateToken,
  authorizeRoles('doctor'),
  authorizeStaffApproval(),
  validateProfileBody(),
  doctorProfileFieldsValidation,
  sendDoctorValidationErrors,
  updateMyProfile,
);
router.get('/:id', doctorIdValidation, getDoctorById);

export default router;
