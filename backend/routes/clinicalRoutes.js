import { Router } from 'express';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';
import {
  cancelAppointment,
  createAppointment,
  createMedicalRecord,
  createPrescription,
  getAppointment,
  getMedicalRecord,
  getPrescription,
  listAppointments,
  listMedicalRecords,
  listNotifications,
  listPrescriptions,
  markAllNotificationsRead,
  markNotificationRead,
  rescheduleAppointment,
  updateAppointmentStatus,
  updateMedicalRecord,
  updatePrescription,
} from '../controllers/clinicalController.js';

const router = Router();

router.use(authenticateToken);

router.get('/appointments', authorizeStaffApproval({ requireApproval: true }), listAppointments);
router.post('/appointments', authorizeRoles('patient'), createAppointment);
router.get('/appointments/:id', authorizeStaffApproval({ requireApproval: true }), getAppointment);
router.patch('/appointments/:id/status', authorizeRoles('doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), updateAppointmentStatus);
router.patch('/appointments/:id/cancel', cancelAppointment);
router.patch('/appointments/:id/reschedule', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), rescheduleAppointment);

router.get('/medical-records', listMedicalRecords);
router.post('/medical-records', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), createMedicalRecord);
router.get('/medical-records/:id', getMedicalRecord);
router.put('/medical-records/:id', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), updateMedicalRecord);

router.get('/prescriptions', listPrescriptions);
router.post('/prescriptions', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), createPrescription);
router.get('/prescriptions/:id', getPrescription);
router.put('/prescriptions/:id', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), updatePrescription);

router.get('/notifications', listNotifications);
router.patch('/notifications/read-all', markAllNotificationsRead);
router.patch('/notifications/:id/read', markNotificationRead);

export default router;
