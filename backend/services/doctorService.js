import mongoose from 'mongoose';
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
    profileImage: profile.profileImage || null,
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
  const profileMatch = {};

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
              profileImage: { $ifNull: ['$profileImage', null] },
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
        profileImage: { $ifNull: ['$profileImage', null] },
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
      return { profile: toProfileDto(existing, user), created: false };
    } catch (error) {
      throw translatePersistenceError(error);
    }
  }

  try {
    const profile = await DoctorProfile.create({ userId, ...fields });
    return { profile: toProfileDto(profile, user), created: true };
  } catch (error) {
    if (error?.code !== 11000) throw translatePersistenceError(error);

    try {
      const profile = await DoctorProfile.findOneAndUpdate(
        { userId },
        { $set: fields },
        { new: true, runValidators: true },
      );
      if (profile) return { profile: toProfileDto(profile, user), created: false };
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
      clinicalProfile: null,
    };
  }
  return toProfileDto(profile, user);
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

  const profile = await DoctorProfile.findOne({ userId });
  if (!profile) {
    throw new HttpError(404, 'Your doctor profile has not been created yet.', undefined, 'DOCTOR_PROFILE_NOT_FOUND');
  }

  Object.assign(profile, profileFieldsFrom(data));
  try {
    await profile.save();
  } catch (error) {
    throw translatePersistenceError(error);
  }
  return toProfileDto(profile, user);
}
