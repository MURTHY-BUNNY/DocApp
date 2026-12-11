import { matchedData, validationResult } from 'express-validator';
import {
  createOrUpdateDoctorProfile,
  getDoctorDirectory,
  getPublicDoctorAvailability,
  getMyDoctorProfile,
  getPublicDoctorProfile,
  updateMyDoctorProfile,
} from '../services/doctorService.js';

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
