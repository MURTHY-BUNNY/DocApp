import { body } from 'express-validator';
import normalizeMobileNumber from '../utils/normalizeMobileNumber.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^\+?\d{7,15}$/;
const STAFF_ROLES = ['doctor', 'receptionist'];
const USER_ROLES = ['doctor', 'patient', 'receptionist'];

function normalizeIdentifier(value) {
  const trimmed = value.trim();
  return EMAIL_PATTERN.test(trimmed)
    ? trimmed.toLowerCase()
    : normalizeMobileNumber(trimmed);
}

export const loginValidation = [
  body('role')
    .isIn(USER_ROLES)
    .withMessage('Role must be doctor, receptionist, or patient.'),
  body('password')
    .isString()
    .notEmpty()
    .withMessage('Password is required.')
    .isLength({ max: 128 })
    .withMessage('Password is too long.'),
  body('rememberMe')
    .optional()
    .isBoolean()
    .withMessage('Remember Me must be a boolean.')
    .toBoolean(),
  body('email')
    .if(body('role').isIn(STAFF_ROLES))
    .isString()
    .withMessage('Enter a valid email address.')
    .bail()
    .trim()
    .customSanitizer(value => value.toLowerCase())
    .isEmail()
    .withMessage('Enter a valid email address.')
    .isLength({ max: 254 })
    .withMessage('Email address is too long.'),
  body('identifier')
    .if(body('role').equals('patient'))
    .isString()
    .withMessage('Enter a valid email address or mobile number.')
    .bail()
    .trim()
    .customSanitizer(normalizeIdentifier)
    .custom(value => EMAIL_PATTERN.test(value) || MOBILE_PATTERN.test(value))
    .withMessage('Enter a valid email address or mobile number.'),
];
