import { Router } from 'express';
import {
  createDoctorProfile,
  getDoctorAvailability,
  getDoctorById,
  getMyProfile,
  listDoctors,
  updateMyProfile,
  validateDirectoryFilters,
  validateDoctorPhotoUpload,
  uploadMyProfilePhoto,
  removeMyProfilePhoto,
  getDoctorProfilePhoto,
} from '../controllers/doctorController.js';
import {
  doctorDirectoryQueryValidation,
  doctorAvailabilityQueryValidation,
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
import { getDoctorDashboard } from '../controllers/dashboardController.js';

const router = Router();

router.get('/dashboard', authenticateToken, authorizeRoles('doctor'), authorizeStaffApproval(), getDoctorDashboard);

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
router.put(
  '/me/photo',
  authenticateToken,
  authorizeRoles('doctor'),
  authorizeStaffApproval({ requireApproval: true }),
  validateDoctorPhotoUpload,
  uploadMyProfilePhoto,
);
router.delete(
  '/me/photo',
  authenticateToken,
  authorizeRoles('doctor'),
  authorizeStaffApproval({ requireApproval: true }),
  removeMyProfilePhoto,
);
router.get('/photo/:id', getDoctorProfilePhoto);
router.get(
  '/:id/availability',
  doctorIdValidation,
  doctorAvailabilityQueryValidation,
  sendDoctorValidationErrors,
  getDoctorAvailability,
);
router.get('/:id', doctorIdValidation, sendDoctorValidationErrors, getDoctorById);

export default router;
