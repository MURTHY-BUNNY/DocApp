import { Router } from 'express';
import authenticateToken from '../middleware/authenticateToken.js';
import authorizeRoles from '../middleware/authorizeRoles.js';
import authorizeStaffApproval from '../middleware/authorizeStaffApproval.js';
import {
  cancelAppointment,
  createAppointment,
  createMedicalRecord,
  createPrescription,
  deleteNotification,
  getAppointment,
  getMedicalRecord,
  getPrescription,
  getUnreadNotificationCount,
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
router.post('/appointments', authorizeRoles('patient', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), createAppointment);
router.get('/appointments/:id', authorizeStaffApproval({ requireApproval: true }), getAppointment);
router.patch('/appointments/:id/status', authorizeRoles('doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), updateAppointmentStatus);
router.patch('/appointments/:id/cancel', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), cancelAppointment);
router.patch('/appointments/:id/reschedule', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), rescheduleAppointment);

router.get('/medical-records', authorizeRoles('patient', 'doctor'), authorizeStaffApproval({ requireApproval: true }), listMedicalRecords);
router.post('/medical-records', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), createMedicalRecord);
router.get('/medical-records/:id', authorizeRoles('patient', 'doctor'), authorizeStaffApproval({ requireApproval: true }), getMedicalRecord);
router.put('/medical-records/:id', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), updateMedicalRecord);

router.get('/prescriptions', authorizeRoles('patient', 'doctor'), authorizeStaffApproval({ requireApproval: true }), listPrescriptions);
router.post('/prescriptions', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), createPrescription);
router.get('/prescriptions/:id', authorizeRoles('patient', 'doctor'), authorizeStaffApproval({ requireApproval: true }), getPrescription);
router.put('/prescriptions/:id', authorizeRoles('doctor'), authorizeStaffApproval({ requireApproval: true }), updatePrescription);

router.get('/notifications', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), listNotifications);
router.get('/notifications/unread-count', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), getUnreadNotificationCount);
router.patch('/notifications/read-all', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), markAllNotificationsRead);
router.patch('/notifications/:id/read', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), markNotificationRead);
router.delete('/notifications/:id', authorizeRoles('patient', 'doctor', 'receptionist'), authorizeStaffApproval({ requireApproval: true }), deleteNotification);

export default router;
