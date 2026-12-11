import Appointment from '../models/Appointment.js';
import MedicalRecord from '../models/MedicalRecord.js';
import Notification from '../models/Notification.js';
import Prescription from '../models/Prescription.js';
import User from '../models/User.js';
import DoctorProfile from '../models/DoctorProfile.js';

const APPOINTMENT_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];

function dayRange(date = new Date()) {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

async function appointmentCounts(filter) {
  const counts = await Promise.all(APPOINTMENT_STATUSES.map(async status => [
    status,
    await Appointment.countDocuments({ ...filter, status }),
  ]));
  return Object.fromEntries(counts);
}

async function buildPatientDashboard(userId) {
  const today = dayRange();
  const baseFilter = { patientId: userId };
  const [user, counts, upcomingAppointmentCount, upcomingAppointments, recentAppointments, recentMedicalRecords, recentPrescriptions, unreadNotificationCount] = await Promise.all([
    User.findById(userId).select('fullName email mobile dateOfBirth gender accountStatus'),
    appointmentCounts(baseFilter),
    Appointment.countDocuments({
      ...baseFilter,
      appointmentDate: { $gte: today.start },
      status: { $in: ['pending', 'confirmed'] },
    }),
    Appointment.find({
      ...baseFilter,
      appointmentDate: { $gte: today.start },
      status: { $in: ['pending', 'confirmed'] },
    }).populate('doctorId', 'fullName specialization').sort({ appointmentDate: 1, startTime: 1 }).limit(5),
    Appointment.find(baseFilter).populate('doctorId', 'fullName specialization').sort({ appointmentDate: -1, updatedAt: -1 }).limit(5),
    MedicalRecord.find(baseFilter).populate('doctorId', 'fullName specialization').sort({ createdAt: -1 }).limit(5),
    Prescription.find(baseFilter).populate('doctorId', 'fullName specialization').sort({ createdAt: -1 }).limit(5),
    Notification.countDocuments({ userId, isRead: false }),
  ]);
  return {
    profile: user,
    summary: {
      upcomingAppointments: upcomingAppointmentCount,
      completedAppointments: counts.completed,
      unreadNotifications: unreadNotificationCount,
    },
    appointmentCounts: counts,
    upcomingAppointments,
    recentAppointments,
    recentMedicalRecords,
    recentPrescriptions,
    unreadNotificationCount,
  };
}

async function buildDoctorDashboard(userId) {
  const [user, doctorProfile] = await Promise.all([
    User.findById(userId).select('fullName email mobile role specialization qualifications experience hospitalName approvalStatus accountStatus'),
    DoctorProfile.findOne({ userId }).select('consultationFee about profileImage languages clinicAddress consultationType availability'),
  ]);
  if (user?.approvalStatus !== 'approved') {
    return {
      profile: user,
      doctorProfile,
      approvalStatus: user?.approvalStatus,
      restricted: true,
    };
  }

  const today = dayRange();
  const baseFilter = { doctorId: userId };
  const [appointmentCountsByStatus, todayAppointments, patientIds, upcomingAppointments, recentAppointments] = await Promise.all([
    appointmentCounts(baseFilter),
    Appointment.countDocuments({ ...baseFilter, appointmentDate: { $gte: today.start, $lt: today.end } }),
    Appointment.distinct('patientId', baseFilter),
    Appointment.find({
      ...baseFilter,
      appointmentDate: { $gte: today.start },
      status: { $in: ['pending', 'confirmed'] },
    }).populate('patientId', 'fullName mobile').sort({ appointmentDate: 1, startTime: 1 }).limit(5),
    Appointment.find(baseFilter).populate('patientId', 'fullName mobile').sort({ appointmentDate: -1, updatedAt: -1 }).limit(5),
  ]);
  return {
    profile: user,
    doctorProfile,
    summary: {
      totalAppointments: Object.values(appointmentCountsByStatus).reduce((total, count) => total + count, 0),
      todayAppointments,
      patients: patientIds.length,
      pendingAppointments: appointmentCountsByStatus.pending,
    },
    appointmentCounts: appointmentCountsByStatus,
    upcomingAppointments,
    recentAppointments,
  };
}

async function buildReceptionistDashboard(userId) {
  const user = await User.findById(userId)
    .select('fullName email mobile role employeeId department hospitalName shiftTiming approvalStatus accountStatus');
  if (user?.approvalStatus !== 'approved') {
    return { profile: user, approvalStatus: user?.approvalStatus, restricted: true };
  }

  const doctorIds = user.hospitalName
    ? await User.distinct('_id', {
      role: 'doctor',
      hospitalName: user.hospitalName,
      approvalStatus: 'approved',
      accountStatus: 'active',
    })
    : [];
  const baseFilter = { doctorId: { $in: doctorIds } };
  const today = dayRange();
  const [appointmentCountsByStatus, todayAppointments, patientIds, upcomingAppointments, recentAppointments] = await Promise.all([
    appointmentCounts(baseFilter),
    Appointment.countDocuments({ ...baseFilter, appointmentDate: { $gte: today.start, $lt: today.end } }),
    Appointment.distinct('patientId', baseFilter),
    Appointment.find({
      ...baseFilter,
      appointmentDate: { $gte: today.start },
      status: { $in: ['pending', 'confirmed'] },
    }).populate('patientId', 'fullName mobile').populate('doctorId', 'fullName specialization').sort({ appointmentDate: 1, startTime: 1 }).limit(5),
    Appointment.find(baseFilter).populate('patientId', 'fullName mobile').populate('doctorId', 'fullName specialization').sort({ appointmentDate: -1, updatedAt: -1 }).limit(5),
  ]);
  return {
    profile: user,
    summary: {
      totalAppointments: Object.values(appointmentCountsByStatus).reduce((total, count) => total + count, 0),
      todayAppointments,
      patients: patientIds.length,
      pendingAppointments: appointmentCountsByStatus.pending,
    },
    appointmentCounts: appointmentCountsByStatus,
    upcomingAppointments,
    recentAppointments,
  };
}

export async function getPatientDashboard(req, res, next) {
  try {
    const dashboard = await buildPatientDashboard(req.user.id);
    res.json({ success: true, dashboard });
  } catch (error) { next(error); }
}

export async function getDoctorDashboard(req, res, next) {
  try {
    const dashboard = await buildDoctorDashboard(req.user.id);
    res.json({ success: true, dashboard });
  } catch (error) { next(error); }
}

export async function getReceptionistDashboard(req, res, next) {
  try {
    const dashboard = await buildReceptionistDashboard(req.user.id);
    res.json({ success: true, dashboard });
  } catch (error) { next(error); }
}
