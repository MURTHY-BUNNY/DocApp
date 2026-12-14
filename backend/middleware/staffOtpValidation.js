import { body } from 'express-validator';

const CHALLENGE_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const verifyStaffOtpValidation = [
  body('challengeId').isString().matches(CHALLENGE_ID_PATTERN)
    .withMessage('The verification session is invalid or has expired.'),
  body('accessToken').optional().isString().isLength({ min: 1, max: 8192 })
    .withMessage('The MSG91 verification token is invalid.'),
  body('testOtp').optional().isString().matches(/^\d{4}$/)
    .withMessage('The development test OTP is invalid.'),
  body().custom((_value, { req }) => {
    const b = req.body || {};
    return Object.hasOwn(b, 'accessToken') !== Object.hasOwn(b, 'testOtp');
  }).withMessage('Provide either an MSG91 verification token or a development test OTP.'),
];

export const resendStaffOtpValidation = [
  body('challengeId').isString().matches(CHALLENGE_ID_PATTERN)
    .withMessage('The verification session is invalid or has expired.'),
  body('purpose').isIn(['staff-login', 'staff-signup'])
    .withMessage('Purpose must be staff-login or staff-signup.'),
];
