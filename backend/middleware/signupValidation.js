import { body } from 'express-validator';
import normalizeMobileNumber from '../utils/normalizeMobileNumber.js';

const STAFF_ROLES = ['doctor', 'receptionist'];
const SPECIALIZATIONS = [
  'Cardiology',
  'Dermatology',
  'General Medicine',
  'Neurology',
  'Obstetrics & Gynaecology',
  'Ophthalmology',
  'Orthopedics',
  'Pediatrics',
  'Psychiatry',
  'Other',
];
const DEPARTMENTS = ['Front Desk', 'Outpatient', 'Emergency', 'Admissions', 'Other'];
const SHIFT_TIMINGS = ['Morning', 'Afternoon', 'Night', 'Rotating'];
const GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'];

const requiredFor = role => body('role').equals(role);

export const signupValidation = [
  body('role')
    .isIn(['doctor', 'receptionist', 'patient'])
    .withMessage('Role must be doctor, receptionist, or patient.'),
  body('fullName')
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Full name must be between 2 and 120 characters.'),
  body('email')
    .trim()
    .customSanitizer(value => value.toLowerCase())
    .isEmail()
    .withMessage('Enter a valid email address.')
    .isLength({ max: 254 })
    .withMessage('Email address is too long.'),
  body('mobile')
    .trim()
    .customSanitizer(normalizeMobileNumber)
    .matches(/^\+?\d{7,15}$/)
    .withMessage('Enter a valid mobile number.'),
  body('password')
    .isString()
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,128}$/)
    .withMessage('Password must be 8–128 characters and include uppercase, lowercase, a number, and a symbol.'),
  body('termsAccepted')
    .custom(value => value === true)
    .withMessage('Accept the Terms and Conditions to create an account.'),
  body('registrationNumber')
    .if(requiredFor('doctor'))
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Medical registration number is required.'),
  body('specialization')
    .if(requiredFor('doctor'))
    .isIn(SPECIALIZATIONS)
    .withMessage('Select a valid specialization.'),
  body('qualifications')
    .if(requiredFor('doctor'))
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Qualifications are required (maximum 200 characters).'),
  body('experience')
    .if(requiredFor('doctor'))
    .isInt({ min: 0, max: 70 })
    .withMessage('Years of experience must be between 0 and 70.')
    .toInt(),
  body('hospital')
    .if(body('role').isIn(STAFF_ROLES))
    .trim()
    .isLength({ min: 1, max: 160 })
    .withMessage('Hospital or clinic name is required.'),
  body('employeeId')
    .if(requiredFor('receptionist'))
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Employee ID is required.'),
  body('department')
    .if(requiredFor('receptionist'))
    .isIn(DEPARTMENTS)
    .withMessage('Select a valid department.'),
  body('shiftTiming')
    .if(requiredFor('receptionist'))
    .isIn(SHIFT_TIMINGS)
    .withMessage('Select a valid shift timing.'),
  body('dateOfBirth')
    .if(requiredFor('patient'))
    .isISO8601({ strict: true, strictSeparator: true })
    .withMessage('Enter a valid date of birth.')
    .bail()
    .custom(value => new Date(value) < new Date())
    .withMessage('Date of birth must be in the past.')
    .toDate(),
  body('gender')
    .if(requiredFor('patient'))
    .isIn(GENDERS)
    .withMessage('Select a valid gender.'),
];
