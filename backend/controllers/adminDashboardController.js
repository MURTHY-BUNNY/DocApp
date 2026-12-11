import Appointment from '../models/Appointment.js';
import User from '../models/User.js';

function monthWindow(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const months = [];
  for (let cursor = new Date(start); cursor < end; cursor.setUTCMonth(cursor.getUTCMonth() + 1)) {
    months.push({
      key: `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}`,
      label: cursor.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
    });
  }
  return { start, end, months };
}

function fillMonthlyCounts(months, rows, valueField = 'count') {
  const byMonth = new Map(rows.map(row => [row._id, row[valueField]]));
  return months.map(month => ({ ...month, [valueField]: byMonth.get(month.key) || 0 }));
}

function monthlyUserRegistrations(role, start, end) {
  return User.aggregate([
    { $match: { role, createdAt: { $gte: start, $lt: end } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
}

function monthlyAppointmentCounts(start, end) {
  return Appointment.aggregate([
    { $match: { appointmentDate: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$appointmentDate', timezone: 'UTC' } },
        count: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);
}

function todayRange(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

export async function getAdminDashboard(_req, res, next) {
  try {
    const now = new Date();
    const today = todayRange(now);
    const window = monthWindow(now);
    const [
      totalPatients,
      totalDoctors,
      totalReceptionists,
      totalAppointments,
      pendingDoctorApprovals,
      pendingReceptionistApprovals,
      todayAppointments,
      completedAppointments,
      patientRegistrations,
      doctorRegistrations,
      appointmentsByMonth,
      appointmentStatuses,
      doctorSpecializations,
      recentPatients,
      recentDoctors,
      recentReceptionists,
      recentAppointments,
      pendingDoctors,
      pendingReceptionists,
    ] = await Promise.all([
      User.countDocuments({ role: 'patient' }),
      User.countDocuments({ role: 'doctor' }),
      User.countDocuments({ role: 'receptionist' }),
      Appointment.countDocuments({}),
      User.countDocuments({ role: 'doctor', approvalStatus: 'pending' }),
      User.countDocuments({ role: 'receptionist', approvalStatus: 'pending' }),
      Appointment.countDocuments({ appointmentDate: { $gte: today.start, $lt: today.end } }),
      Appointment.countDocuments({ status: 'completed' }),
      monthlyUserRegistrations('patient', window.start, window.end),
      monthlyUserRegistrations('doctor', window.start, window.end),
      monthlyAppointmentCounts(window.start, window.end),
      Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
      User.aggregate([
        { $match: { role: 'doctor' } },
        { $group: { _id: '$specialization', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      User.find({ role: 'patient' }).select('fullName email mobile accountStatus createdAt').sort({ createdAt: -1 }).limit(5),
      User.find({ role: 'doctor' }).select('fullName email mobile specialization approvalStatus accountStatus createdAt').populate('specializationId', 'name').sort({ createdAt: -1 }).limit(5),
      User.find({ role: 'receptionist' }).select('fullName email mobile department hospitalName approvalStatus accountStatus createdAt').sort({ createdAt: -1 }).limit(5),
      Appointment.find({}).select('-notes').populate('patientId', 'fullName').populate('doctorId', 'fullName specialization').sort({ createdAt: -1 }).limit(5),
      User.find({ role: 'doctor', approvalStatus: 'pending' }).select('fullName email mobile specialization registrationNumber qualifications experience hospitalName createdAt').sort({ createdAt: 1 }).limit(10),
      User.find({ role: 'receptionist', approvalStatus: 'pending' }).select('fullName email mobile employeeId department hospitalName shiftTiming createdAt').sort({ createdAt: 1 }).limit(10),
    ]);

    const statusCounts = Object.fromEntries(appointmentStatuses.map(({ _id, count }) => [_id, count]));
    const monthlyPatients = fillMonthlyCounts(window.months, patientRegistrations);
    const monthlyDoctors = fillMonthlyCounts(window.months, doctorRegistrations);
    const monthlyAppointments = fillMonthlyCounts(window.months, appointmentsByMonth);
    res.json({
      success: true,
      dashboard: {
        summary: {
          totalPatients,
          totalDoctors,
          totalReceptionists,
          totalAppointments,
          pendingDoctorApprovals,
          pendingReceptionistApprovals,
          todayAppointments,
          completedAppointments,
        },
        analytics: {
          patientRegistrations: monthlyPatients,
          doctorRegistrations: monthlyDoctors,
          appointmentTrends: monthlyAppointments,
          appointmentStatusDistribution: ['pending', 'confirmed', 'completed', 'cancelled', 'rejected']
            .map(status => ({ status, count: statusCounts[status] || 0 })),
          doctorSpecializationDistribution: doctorSpecializations
            .map(({ _id, count }) => ({ specialization: _id || 'Unspecified', count })),
          monthlyOperationalSummary: monthlyAppointments.map((month, index) => ({
            ...month,
            patients: monthlyPatients[index].count,
            doctors: monthlyDoctors[index].count,
            completedAppointments: month.completed || 0,
          })),
        },
        recentActivity: {
          patients: recentPatients,
          doctors: recentDoctors,
          receptionists: recentReceptionists,
          appointments: recentAppointments,
          pendingApprovals: [...pendingDoctors, ...pendingReceptionists]
            .sort((left, right) => left.createdAt - right.createdAt)
            .slice(0, 10),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}
