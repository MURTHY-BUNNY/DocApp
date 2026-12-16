import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import DoctorProfile from '../models/DoctorProfile.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';

const PROFILE_FIELDS = [
  'consultationFee',
  'about',
  'profileImage',
  'languages',
  'clinicAddress',
  'consultationType',
  'availability',
];

export function doctorPhotoUrl(profile) {
  if (profile.profilePhotoFileId) {
    return `/api/doctors/photo/${profile._id.toString()}`;
  }
  return profile.profileImage || null;
}

function timeToMinutes(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(value) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function translatePersistenceError(error) {
  if (error?.code === 11000) {
    return new HttpError(409, 'A doctor profile already exists for this account.', undefined, 'DOCTOR_PROFILE_EXISTS');
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    return new HttpError(400, 'The doctor profile details are invalid.', undefined, 'DOCTOR_PROFILE_INVALID');
  }
  return error;
}

function profileFieldsFrom(data) {
  return Object.fromEntries(
    PROFILE_FIELDS
      .filter(field => Object.hasOwn(data, field))
      .map(field => [field, data[field]]),
  );
}

async function findApprovedDoctor(userId) {
  const user = await User.findOne({
    _id: userId,
    role: 'doctor',
    approvalStatus: 'approved',
    accountStatus: { $in: ['active', null] },
  }).select('fullName specialization qualifications experience');

  if (!user) {
    throw new HttpError(
      403,
      'Only approved and active doctors can manage a public profile.',
      undefined,
      'DOCTOR_NOT_APPROVED',
    );
  }
  return user;
}

function toProfileDto(profile, user) {
  return {
    id: profile._id.toString(),
    fullName: user.fullName,
    specialization: user.specialization,
    qualifications: user.qualifications,
    experience: user.experience,
    consultationFee: profile.consultationFee,
    about: profile.about || '',
    profileImage: doctorPhotoUrl(profile),
    languages: profile.languages || [],
    clinicAddress: profile.clinicAddress || '',
    consultationType: profile.consultationType || null,
    availability: profile.availability || [],
  };
}

function directoryPipeline(filters, { page, limit }) {
  const userMatch = {
    'user.role': 'doctor',
    'user.approvalStatus': 'approved',
    'user.accountStatus': { $in: ['active', null] },
  };
  const profileMatch = {
    $or: [
      { consultationFee: { $exists: true, $ne: null, $gte: 0 } },
      { consultationFee: { $exists: false } },
      { consultationFee: null },
    ],
  };

  if (filters.search) {
    userMatch['user.fullName'] = { $regex: escapeRegex(filters.search), $options: 'i' };
  }
  if (filters.specialization) {
    userMatch['user.specialization'] = {
      $regex: `^${escapeRegex(filters.specialization)}$`,
      $options: 'i',
    };
  }
  if (filters.minExperience !== undefined || filters.maxExperience !== undefined) {
    userMatch['user.experience'] = {};
    if (filters.minExperience !== undefined) userMatch['user.experience'].$gte = filters.minExperience;
    if (filters.maxExperience !== undefined) userMatch['user.experience'].$lte = filters.maxExperience;
  }
  if (filters.minFee !== undefined || filters.maxFee !== undefined) {
    profileMatch.consultationFee = {};
    if (filters.minFee !== undefined) profileMatch.consultationFee.$gte = filters.minFee;
    if (filters.maxFee !== undefined) profileMatch.consultationFee.$lte = filters.maxFee;
  }
  if (filters.location) {
    profileMatch.clinicAddress = { $regex: escapeRegex(filters.location), $options: 'i' };
  }

  const sortBy = filters.sortBy || 'name';
  const sort = sortBy === 'fee-low'
    ? { consultationFee: 1, 'user.fullName': 1 }
    : sortBy === 'fee-high'
      ? { consultationFee: -1, 'user.fullName': 1 }
      : { 'user.fullName': 1 };

  return [
    {
      $lookup: {
        from: User.collection.name,
        localField: 'userId',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    { $match: userMatch },
    { $match: profileMatch },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        doctors: [
          { $sort: sort },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              id: { $toString: '$_id' },
              fullName: '$user.fullName',
              specialization: '$user.specialization',
              qualifications: '$user.qualifications',
              experience: '$user.experience',
              consultationFee: 1,
              about: { $ifNull: ['$about', ''] },
              profileImage: {
                $cond: [
                  { $ne: [{ $ifNull: ['$profilePhotoFileId', null] }, null] },
                  { $concat: ['/api/doctors/photo/', { $toString: '$_id' }] },
                  { $ifNull: ['$profileImage', null] },
                ],
              },
              languages: { $ifNull: ['$languages', []] },
              clinicAddress: { $ifNull: ['$clinicAddress', ''] },
              consultationType: { $ifNull: ['$consultationType', null] },
              availability: { $ifNull: ['$availability', []] },
            },
          },
        ],
      },
    },
  ];
}

const publicDoctorMatch = {
  'user.role': 'doctor',
  'user.approvalStatus': 'approved',
  'user.accountStatus': { $in: ['active', null] },
};

function publicDoctorPipeline(profileMatch) {
  return [
    { $match: profileMatch },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'userId',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    { $match: publicDoctorMatch },
    {
      $project: {
        _id: 0,
        id: { $toString: '$_id' },
        fullName: '$user.fullName',
        specialization: '$user.specialization',
        qualifications: '$user.qualifications',
        experience: '$user.experience',
        consultationFee: 1,
        about: { $ifNull: ['$about', ''] },
        profileImage: {
          $cond: [
            { $ne: [{ $ifNull: ['$profilePhotoFileId', null] }, null] },
            { $concat: ['/api/doctors/photo/', { $toString: '$_id' }] },
            { $ifNull: ['$profileImage', null] },
          ],
        },
        languages: { $ifNull: ['$languages', []] },
        clinicAddress: { $ifNull: ['$clinicAddress', ''] },
        consultationType: { $ifNull: ['$consultationType', null] },
        availability: { $ifNull: ['$availability', []] },
      },
    },
    { $limit: 1 },
  ];
}

export async function createOrUpdateDoctorProfile(userId, data) {
  const user = await findApprovedDoctor(userId);
  const fields = profileFieldsFrom(data);
  const existing = await DoctorProfile.findOne({ userId });

  if (existing) {
    Object.assign(existing, fields);
    try {
      await existing.save();
      return { profile: { ...toProfileDto(existing, user), hasPublicProfile: true }, created: false };
    } catch (error) {
      throw translatePersistenceError(error);
    }
  }

  try {
    const profile = await DoctorProfile.create({ userId, ...fields });
    return { profile: { ...toProfileDto(profile, user), hasPublicProfile: true }, created: true };
  } catch (error) {
    if (error?.code !== 11000) throw translatePersistenceError(error);

    try {
      const profile = await DoctorProfile.findOneAndUpdate(
        { userId },
        { $set: fields },
        { new: true, runValidators: true },
      );
      if (profile) return { profile: { ...toProfileDto(profile, user), hasPublicProfile: true }, created: false };
    } catch (updateError) {
      throw translatePersistenceError(updateError);
    }
    throw translatePersistenceError(error);
  }
}

export async function getDoctorDirectory(filters) {
  const page = filters.page || 1;
  const limit = filters.limit || 12;
  const [result = { metadata: [], doctors: [] }] = await DoctorProfile.aggregate(
    directoryPipeline(filters, { page, limit }),
  );
  const total = result.metadata[0]?.total || 0;

  return {
    doctors: result.doctors,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getPublicDoctorAvailability(profileId, dateValue) {
  if (typeof dateValue !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    throw new HttpError(400, 'Date must use YYYY-MM-DD format.', 'date', 'DATE_FILTER_INVALID');
  }
  const dayStart = new Date(`${dateValue}T00:00:00.000Z`);
  if (Number.isNaN(dayStart.getTime()) || dayStart.toISOString().slice(0, 10) !== dateValue) {
    throw new HttpError(400, 'Date is invalid.', 'date', 'DATE_FILTER_INVALID');
  }
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
  const currentDate = new Date();
  const todayValue = currentDate.toISOString().slice(0, 10);
  if (dateValue < todayValue) {
    throw new HttpError(400, 'Date must be today or in the future.', 'date', 'DATE_FILTER_INVALID');
  }
  const profile = await DoctorProfile.findById(profileId).select('userId availability').lean();
  if (!profile) {
    throw new HttpError(404, 'Doctor profile was not found.', undefined, 'DOCTOR_NOT_FOUND');
  }
  const doctor = await User.findOne({
    _id: profile.userId,
    role: 'doctor',
    approvalStatus: 'approved',
    accountStatus: { $in: ['active', null] },
  }).select('_id').lean();
  if (!doctor) {
    throw new HttpError(404, 'Doctor profile was not found.', undefined, 'DOCTOR_NOT_FOUND');
  }

  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayStart.getUTCDay()];
  const appointments = await Appointment.find({
    doctorId: doctor._id,
    appointmentDate: { $gte: dayStart, $lt: dayEnd },
    status: { $nin: ['cancelled', 'rejected'] },
  }).select('startTime endTime').lean();
  const busyRanges = appointments.map(appointment => ({
    start: timeToMinutes(appointment.startTime),
    end: timeToMinutes(appointment.endTime),
  }));
  const currentMinutes = currentDate.getUTCHours() * 60 + currentDate.getUTCMinutes();
  const slots = [];

  for (const range of profile.availability || []) {
    if (range.dayOfWeek !== weekday) continue;
    const rangeStart = timeToMinutes(range.startTime);
    const rangeEnd = timeToMinutes(range.endTime);
    for (let start = rangeStart; start + 30 <= rangeEnd; start += 30) {
      const end = start + 30;
      if (dateValue === todayValue && start <= currentMinutes) continue;
      if (busyRanges.some(busy => start < busy.end && end > busy.start)) continue;
      slots.push({
        startTime: minutesToTime(start),
        endTime: minutesToTime(end),
      });
    }
  }
  return { date: dateValue, slots };
}

export async function getPublicDoctorProfile(profileId) {
  const id = new mongoose.Types.ObjectId(profileId);
  const [profile] = await DoctorProfile.aggregate(publicDoctorPipeline({ _id: id }));
  if (!profile) {
    throw new HttpError(404, 'Doctor profile was not found.', undefined, 'DOCTOR_NOT_FOUND');
  }
  return profile;
}

export async function getMyDoctorProfile(userId) {
  const user = await User.findById(userId)
    .select('fullName specialization qualifications experience hospitalName registrationNumber email mobile role approvalStatus accountStatus');
  if (!user || user.role !== 'doctor') {
    throw new HttpError(404, 'Doctor profile was not found.', undefined, 'DOCTOR_NOT_FOUND');
  }
  if (user.accountStatus === 'suspended') {
    throw new HttpError(
      403,
      'This account has been suspended. Contact DocCare support.',
      undefined,
      'ACCOUNT_SUSPENDED',
    );
  }
  if (user.approvalStatus === 'rejected') {
    throw new HttpError(
      403,
      'This account has been rejected. Contact DocCare support.',
      undefined,
      'ACCOUNT_REJECTED',
    );
  }
  const profile = await DoctorProfile.findOne({ userId });
  if (!profile) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      registrationNumber: user.registrationNumber,
      specialization: user.specialization,
      qualifications: user.qualifications,
      experience: user.experience,
      hospital: user.hospitalName,
      approvalStatus: user.approvalStatus,
      accountStatus: user.accountStatus,
      hasPublicProfile: false,
      consultationFee: null,
      about: '',
      profileImage: null,
      languages: [],
      clinicAddress: '',
      consultationType: null,
      availability: [],
    };
  }
  return { ...toProfileDto(profile, user), hasPublicProfile: true };
}

export async function updateMyDoctorProfile(userId, data) {
  const user = await User.findById(userId)
    .select('fullName specialization qualifications experience hospitalName registrationNumber email mobile role approvalStatus accountStatus');
  if (!user || user.role !== 'doctor') {
    throw new HttpError(404, 'Doctor profile was not found.', undefined, 'DOCTOR_NOT_FOUND');
  }
  if (user.accountStatus === 'suspended') {
    throw new HttpError(
      403,
      'This account has been suspended. Contact DocCare support.',
      undefined,
      'ACCOUNT_SUSPENDED',
    );
  }
  if (user.approvalStatus === 'rejected') {
    throw new HttpError(
      403,
      'This account has been rejected. Contact DocCare support.',
      undefined,
      'ACCOUNT_REJECTED',
    );
  }
  if ((Object.hasOwn(data, 'availability') || Object.hasOwn(data, 'consultationFee'))
    && (user.approvalStatus !== 'approved' || !['active', null].includes(user.accountStatus))) {
    throw new HttpError(
      403,
      'Only approved and active doctors can manage availability.',
      undefined,
      'DOCTOR_NOT_APPROVED',
    );
  }

  let profile = await DoctorProfile.findOne({ userId });
  const fields = profileFieldsFrom(data);

  if (!profile) {
    // Allow upsert only when the caller supplies enough data to create a valid profile
    if (!Object.hasOwn(data, 'consultationFee')) {
      throw new HttpError(
        400,
        'Consultation fee is required to create your first public profile.',
        'consultationFee',
        'DOCTOR_PROFILE_INVALID',
      );
    }
    try {
      profile = await DoctorProfile.create({ userId, ...fields });
      return { ...toProfileDto(profile, user), hasPublicProfile: true };
    } catch (error) {
      throw translatePersistenceError(error);
    }
  }

  Object.assign(profile, fields);
  try {
    await profile.save();
  } catch (error) {
    throw translatePersistenceError(error);
  }
  return { ...toProfileDto(profile, user), hasPublicProfile: true };
}
