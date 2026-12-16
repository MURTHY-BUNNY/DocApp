import { matchedData, validationResult } from 'express-validator';
import multer from 'multer';
import mongoose from 'mongoose';
import DoctorProfile from '../models/DoctorProfile.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import {
  createOrUpdateDoctorProfile,
  getDoctorDirectory,
  getPublicDoctorAvailability,
  getMyDoctorProfile,
  getPublicDoctorProfile,
  updateMyDoctorProfile,
} from '../services/doctorService.js';

const doctorPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      callback(new HttpError(
        415,
        'Only JPEG, PNG, and WebP images are supported.',
        'photo',
        'DOCTOR_PHOTO_FORMAT_INVALID',
      ));
      return;
    }
    callback(null, true);
  },
});

function doctorPhotoBucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'doctorProfilePhotos',
  });
}

async function uploadDoctorPhotoBuffer(file, userId) {
  const isPng = file.buffer.length >= 8
    && file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = file.buffer.length >= 3
    && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
  const isWebp = file.buffer.length >= 12
    && file.buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && file.buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isPng && !isJpeg && !isWebp) {
    throw new HttpError(
      415,
      'The uploaded image contents do not match a supported image format.',
      'photo',
      'DOCTOR_PHOTO_FORMAT_INVALID',
    );
  }
  const bucket = doctorPhotoBucket();
  const fileId = new mongoose.Types.ObjectId();
  await new Promise((resolve, reject) => {
    const stream = bucket.openUploadStreamWithId(fileId, `doctor-${userId}-${Date.now()}`, {
      contentType: file.mimetype,
      metadata: { userId: userId.toString(), originalName: file.originalname },
    });
    stream.on('error', reject);
    stream.on('finish', resolve);
    stream.end(file.buffer);
  });
  return fileId;
}

export function validateDoctorPhotoUpload(req, res, next) {
  doctorPhotoUpload.single('photo')(req, res, error => {
    if (!error) {
      if (!req.file) {
        res.status(400).json({
          success: false,
          code: 'DOCTOR_PHOTO_REQUIRED',
          message: 'Select an image to upload.',
        });
        return;
      }
      next();
      return;
    }
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        success: false,
        code: 'DOCTOR_PHOTO_TOO_LARGE',
        message: 'Profile photos must be 2 MB or smaller.',
      });
      return;
    }
    if (error?.status) {
      res.status(error.status).json({
        success: false,
        code: error.code,
        message: error.message,
      });
      return;
    }
    next(error);
  });
}

const PROFILE_FIELDS = [
  'consultationFee',
  'about',
  'profileImage',
  'languages',
  'clinicAddress',
  'consultationType',
  'availability',
];

function profileDataFromRequest(body) {
  return Object.fromEntries(
    PROFILE_FIELDS
      .filter(field => Object.hasOwn(body, field))
      .map(field => [field, body[field]]),
  );
}

function sendValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      code: 'DOCTOR_REQUEST_INVALID',
      message: 'Please correct the doctor directory filters and try again.',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }
  next();
}

export async function createDoctorProfile(req, res, next) {
  try {
    const result = await createOrUpdateDoctorProfile(
      req.user.id,
      profileDataFromRequest(req.body),
    );
    res.status(result.created ? 201 : 200).json({
      success: true,
      doctor: result.profile,
    });
  } catch (error) {
    next(error);
  }
}

export function validateDirectoryFilters(req, res, next) {
  sendValidationErrors(req, res, next);
}

export async function listDoctors(req, res, next) {
  try {
    const filters = matchedData(req, { locations: ['query'] });
    const result = await getDoctorDirectory(filters);
    res.status(200).json({
      success: true,
      doctors: result.doctors,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorById(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      code: 'DOCTOR_REQUEST_INVALID',
      message: 'The doctor ID is invalid.',
      errors: errors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const doctor = await getPublicDoctorProfile(req.params.id);
    res.status(200).json({ success: true, doctor });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorAvailability(req, res, next) {
  try {
    const availability = await getPublicDoctorAvailability(req.params.id, req.query.date);
    res.status(200).json({ success: true, availability });
  } catch (error) {
    next(error);
  }
}

export async function getMyProfile(req, res, next) {
  try {
    const doctor = await getMyDoctorProfile(req.user.id);
    res.status(200).json({ success: true, doctor });
  } catch (error) {
    next(error);
  }
}

export async function updateMyProfile(req, res, next) {
  try {
    const doctor = await updateMyDoctorProfile(
      req.user.id,
      profileDataFromRequest(req.body),
    );
    res.status(200).json({ success: true, doctor });
  } catch (error) {
    next(error);
  }
}

export async function uploadMyProfilePhoto(req, res, next) {
  try {
    const user = await User.findOne({
      _id: req.user.id,
      role: 'doctor',
      approvalStatus: 'approved',
      accountStatus: { $in: ['active', null] },
    }).select('_id');
    if (!user) {
      throw new HttpError(403, 'Only approved and active doctors can update a profile photo.', undefined, 'DOCTOR_NOT_APPROVED');
    }

    const profile = await DoctorProfile.findOne({ userId: user._id });
    const targetProfile = profile || await DoctorProfile.create({ userId: user._id });

    const previousFileId = targetProfile.profilePhotoFileId;
    const fileId = await uploadDoctorPhotoBuffer(req.file, user._id);
    targetProfile.profilePhotoFileId = fileId;
    targetProfile.profilePhotoMimeType = req.file.mimetype;
    targetProfile.profilePhotoSize = req.file.size;
    await targetProfile.save();

    if (previousFileId) {
      await doctorPhotoBucket().delete(previousFileId).catch(() => {});
    }

    res.status(200).json({
      success: true,
      doctor: {
        id: targetProfile._id.toString(),
        profileImage: `/api/doctors/photo/${targetProfile._id.toString()}`,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function removeMyProfilePhoto(req, res, next) {
  try {
    const profile = await DoctorProfile.findOne({ userId: req.user.id });
    if (!profile) {
      res.json({ success: true, doctor: { profileImage: null } });
      return;
    }
    if (!profile.profilePhotoFileId) {
      res.json({ success: true, doctor: { id: profile._id.toString(), profileImage: profile.profileImage || null } });
      return;
    }
    const fileId = profile.profilePhotoFileId;
    profile.profilePhotoFileId = undefined;
    profile.profilePhotoMimeType = undefined;
    profile.profilePhotoSize = undefined;
    await profile.save();
    await doctorPhotoBucket().delete(fileId).catch(() => {});
    res.json({ success: true, doctor: { id: profile._id.toString(), profileImage: profile.profileImage || null } });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorProfilePhoto(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(404, 'Doctor photo was not found.', undefined, 'DOCTOR_PHOTO_NOT_FOUND');
    const profile = await DoctorProfile.findById(req.params.id);
    if (!profile?.profilePhotoFileId) throw new HttpError(404, 'Doctor photo was not found.', undefined, 'DOCTOR_PHOTO_NOT_FOUND');
    const doctor = await User.findOne({
      _id: profile.userId,
      role: 'doctor',
      approvalStatus: 'approved',
      accountStatus: { $in: ['active', null] },
    }).select('_id');
    if (!doctor) throw new HttpError(404, 'Doctor photo was not found.', undefined, 'DOCTOR_PHOTO_NOT_FOUND');

    const bucket = doctorPhotoBucket();
    const files = await bucket.find({ _id: profile.profilePhotoFileId }).toArray();
    if (files.length === 0) throw new HttpError(404, 'Doctor photo was not found.', undefined, 'DOCTOR_PHOTO_NOT_FOUND');
    res.set({
      'Content-Type': profile.profilePhotoMimeType || files[0].contentType || 'application/octet-stream',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    bucket.openDownloadStream(profile.profilePhotoFileId).on('error', next).pipe(res);
  } catch (error) {
    next(error);
  }
}
