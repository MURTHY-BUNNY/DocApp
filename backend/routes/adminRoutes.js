import { Router } from 'express';
import { body } from 'express-validator';
import {
  getAdminProfile,
  adminLogin,
  updateAdminPassword,
  updateAdminProfile,
} from '../controllers/adminAuthController.js';
import { getAdminDashboard } from '../controllers/adminDashboardController.js';
import {
  approveDoctor,
  approveReceptionist,
  assignDoctorSpecialization,
  cancelAppointment,
  createDepartment,
  createSpecialization,
  deleteDoctorProfile,
  getAppointment,
  getDoctor,
  getPatient,
  getReceptionist,
  listAppointments,
  listAuditLogs,
  listDepartments,
  listDoctors,
  listPatients,
  listReceptionists,
  listSpecializations,
  reactivateDoctor,
  reactivateReceptionist,
  rejectDoctor,
  rejectReceptionist,
  suspendDoctor,
  suspendReceptionist,
  updateDepartment,
  updateDepartmentStatus,
  updatePatientStatus,
  updateSpecialization,
  updateSpecializationStatus,
} from '../controllers/adminManagementController.js';
import { getSession, signout } from '../controllers/authController.js';
import { loginRateLimiter } from '../middleware/authRateLimiters.js';
import { adminLoginValidation } from '../middleware/adminLoginValidation.js';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';

const router = Router();

router.post('/auth/login', loginRateLimiter, adminLoginValidation, adminLogin);
router.post('/auth/logout', signout);
router.get('/auth/session', authenticateToken, authorizeRoles('admin'), getSession);

router.use(authenticateToken, authorizeRoles('admin'));

router.get('/dashboard', getAdminDashboard);
router.get('/audit-logs', listAuditLogs);

router.get('/doctors', listDoctors);
router.get('/doctors/:id', getDoctor);
router.delete('/doctors/:id/profile', deleteDoctorProfile);
router.post('/doctors/:id/approve', approveDoctor);
router.post('/doctors/:id/reject', rejectDoctor);
router.post('/doctors/:id/suspend', suspendDoctor);
router.post('/doctors/:id/reactivate', reactivateDoctor);
router.put('/doctors/:id/specialization', assignDoctorSpecialization);

router.get('/receptionists', listReceptionists);
router.get('/receptionists/:id', getReceptionist);
router.post('/receptionists/:id/approve', approveReceptionist);
router.post('/receptionists/:id/reject', rejectReceptionist);
router.post('/receptionists/:id/suspend', suspendReceptionist);
router.post('/receptionists/:id/reactivate', reactivateReceptionist);

router.get('/patients', listPatients);
router.get('/patients/:id', getPatient);
router.patch('/patients/:id/status', updatePatientStatus);

router.get('/appointments', listAppointments);
router.get('/appointments/:id', getAppointment);
router.patch('/appointments/:id/cancel', cancelAppointment);

router.get('/specializations', listSpecializations);
router.post('/specializations', createSpecialization);
router.put('/specializations/:id', updateSpecialization);
router.patch('/specializations/:id/status', updateSpecializationStatus);
router.get('/departments', listDepartments);
router.post('/departments', createDepartment);
router.put('/departments/:id', updateDepartment);
router.patch('/departments/:id/status', updateDepartmentStatus);

router.get('/profile', getAdminProfile);
router.put('/profile', updateAdminProfile);
router.put('/password', [
  body('currentPassword').isString().notEmpty().isLength({ max: 128 }),
  body('newPassword')
    .isString()
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,128}$/)
    .withMessage('Password must be 8–128 characters and include uppercase, lowercase, a number, and a symbol.'),
], updateAdminPassword);

export default router;
