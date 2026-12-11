import { body, param, query, validationResult } from 'express-validator';

const PROFILE_FIELDS = new Set([
  'consultationFee',
  'about',
  'profileImage',
  'languages',
  'clinicAddress',
  'consultationType',
  'availability',
]);
const QUERY_FIELDS = new Set([
  'page',
  'limit',
  'search',
  'specialization',
  'location',
  'minExperience',
  'maxExperience',
  'minFee',
  'maxFee',
  'sortBy',
]);
const DAYS_OF_WEEK = new Set([
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]);
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function availabilityHasNoOverlaps(slots) {
  const groupedSlots = new Map();
  for (const slot of slots) {
    const daySlots = groupedSlots.get(slot.dayOfWeek) || [];
    daySlots.push(slot);
    groupedSlots.set(slot.dayOfWeek, daySlots);
  }
  return [...groupedSlots.values()].every(daySlots => {
    const sorted = [...daySlots].sort((left, right) => left.startTime.localeCompare(right.startTime));
    return sorted.every((slot, index) => index === 0 || sorted[index - 1].endTime <= slot.startTime);
  });
}

function rejectUnknownFields(req, res, allowedFields, { requireFee = false } = {}) {
  const bodyValue = req.body;
  const bodyIsObject = bodyValue !== null
    && typeof bodyValue === 'object'
    && !Array.isArray(bodyValue);
  const unknownField = bodyIsObject
    ? Object.keys(bodyValue).find(field => !allowedFields.has(field))
    : undefined;

  if (!bodyIsObject || Object.keys(bodyValue).length === 0 || unknownField) {
    const field = unknownField || 'body';
    const message = unknownField
      ? 'This field is not permitted in a doctor profile.'
      : 'A doctor profile request body is required.';
    res.status(400).json({
      success: false,
      code: 'DOCTOR_REQUEST_INVALID',
      message: 'Please correct the doctor profile details and try again.',
      errors: [{ field, message }],
    });
    return false;
  }

  if (requireFee && !Object.hasOwn(bodyValue, 'consultationFee')) {
    res.status(400).json({
      success: false,
      code: 'DOCTOR_REQUEST_INVALID',
      message: 'Please correct the doctor profile details and try again.',
      errors: [{ field: 'consultationFee', message: 'Consultation fee is required.' }],
    });
    return false;
  }

  return true;
}

export function validateProfileBody({ requireFee = false } = {}) {
  return (req, res, next) => {
    if (rejectUnknownFields(req, res, PROFILE_FIELDS, { requireFee })) next();
  };
}

export function validateDoctorDirectoryQuery(req, res, next) {
  const unknownField = Object.keys(req.query).find(field => !QUERY_FIELDS.has(field));
  if (unknownField) {
    res.status(400).json({
      success: false,
      code: 'DOCTOR_REQUEST_INVALID',
      message: 'The doctor directory query contains an unsupported filter.',
      errors: [{ field: unknownField, message: 'This query parameter is not supported.' }],
    });
    return;
  }
  next();
}

export function validateDoctorDirectoryRanges(req, res, next) {
  const { minExperience, maxExperience, minFee, maxFee } = req.query;
  const experienceRangeIsInvalid = minExperience !== undefined
    && maxExperience !== undefined
    && Number(minExperience) > Number(maxExperience);
  const feeRangeIsInvalid = minFee !== undefined
    && maxFee !== undefined
    && Number(minFee) > Number(maxFee);

  if (experienceRangeIsInvalid || feeRangeIsInvalid) {
    res.status(400).json({
      success: false,
      code: 'DOCTOR_REQUEST_INVALID',
      message: 'Please correct the doctor directory filters and try again.',
      errors: [{
        field: experienceRangeIsInvalid ? 'minExperience' : 'minFee',
        message: 'Minimum filters cannot exceed maximum filters.',
      }],
    });
    return;
  }
  next();
}

export function sendDoctorValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    next();
    return;
  }

  res.status(400).json({
    success: false,
    code: 'DOCTOR_REQUEST_INVALID',
    message: 'Please correct the doctor profile details and try again.',
    errors: errors.array().map(error => ({
      field: error.path,
      message: error.msg,
    })),
  });
}

export const doctorProfileFieldsValidation = [
  body('consultationFee')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Consultation fee must be a non-negative number.')
    .toFloat(),
  body('about')
    .optional()
    .isString()
    .withMessage('About must be text.')
    .bail()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('About cannot exceed 2000 characters.'),
  body('profileImage')
    .optional()
    .isString()
    .withMessage('Profile image must be a URL.')
    .bail()
    .trim()
    .custom(value => value === '' || /^https?:\/\/\S+$/i.test(value))
    .withMessage('Profile image must be an HTTP or HTTPS URL.')
    .isLength({ max: 2048 })
    .withMessage('Profile image URL is too long.'),
  body('languages')
    .optional()
    .isArray({ max: 20 })
    .withMessage('Languages must be a list with no more than 20 entries.')
    .bail()
    .customSanitizer(values => values.map(value => (
      typeof value === 'string' ? value.trim() : value
    ))),
  body('languages.*')
    .optional()
    .isString()
    .withMessage('Each language must be text.')
    .bail()
    .isLength({ min: 1, max: 50 })
    .withMessage('Each language must be between 1 and 50 characters.'),
  body('clinicAddress')
    .optional()
    .isString()
    .withMessage('Clinic address must be text.')
    .bail()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Clinic address cannot exceed 500 characters.'),
  body('consultationType')
    .optional()
    .isIn(['in-person', 'online', 'both'])
    .withMessage('Consultation type must be in-person, online, or both.'),
  body('availability')
    .optional()
    .isArray({ max: 35 })
    .withMessage('Availability must be a list of no more than 35 time slots.')
    .bail()
    .custom(slots => slots.every(slot => (
      slot
      && typeof slot === 'object'
      && !Array.isArray(slot)
      && Object.keys(slot).length === 3
      && Object.keys(slot).every(key => ['dayOfWeek', 'startTime', 'endTime'].includes(key))
      && DAYS_OF_WEEK.has(slot.dayOfWeek)
      && TIME_PATTERN.test(slot.startTime)
      && TIME_PATTERN.test(slot.endTime)
      && slot.startTime < slot.endTime
    )) && availabilityHasNoOverlaps(slots))
    .withMessage('Each availability slot needs a valid weekday and start/end times, without overlapping times on the same day.'),
];

export const doctorDirectoryQueryValidation = [
  query('page').optional().isInt({ min: 1, max: 100000 }).withMessage('Page must be a positive integer.').toInt(),
  query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50.').toInt(),
  query('search').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Name search must be between 1 and 100 characters.'),
  query('specialization').optional().trim().isLength({ min: 1, max: 100 }).withMessage('Specialization must be between 1 and 100 characters.'),
  query('location').optional().trim().isLength({ min: 1, max: 200 }).withMessage('Location must be between 1 and 200 characters.'),
  query('minExperience').optional().isInt({ min: 0, max: 70 }).withMessage('Minimum experience must be between 0 and 70 years.').toInt(),
  query('maxExperience').optional().isInt({ min: 0, max: 70 }).withMessage('Maximum experience must be between 0 and 70 years.').toInt(),
  query('minFee').optional().isFloat({ min: 0 }).withMessage('Minimum fee must be a non-negative number.').toFloat(),
  query('maxFee').optional().isFloat({ min: 0 }).withMessage('Maximum fee must be a non-negative number.').toFloat(),
  query('sortBy').optional().isIn(['name', 'fee-low', 'fee-high']).withMessage('Sort by name or consultation fee.'),
];

export const doctorIdValidation = [
  param('id').isMongoId().withMessage('Doctor ID must be a valid MongoDB ObjectId.'),
];

export const doctorAvailabilityQueryValidation = [
  query('date')
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('Date must use YYYY-MM-DD format.')
    .bail()
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('Date must be a valid calendar date.'),
];
