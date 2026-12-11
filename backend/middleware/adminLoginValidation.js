import { body } from 'express-validator';

export const adminLoginValidation = [
  body('email')
    .isString()
    .withMessage('Enter a valid email address.')
    .bail()
    .trim()
    .customSanitizer(value => value.toLowerCase())
    .isEmail()
    .withMessage('Enter a valid email address.')
    .isLength({ max: 254 })
    .withMessage('Email address is too long.'),
  body('password')
    .isString()
    .withMessage('Password is required.')
    .bail()
    .notEmpty()
    .isLength({ max: 128 })
    .withMessage('Password is too long.'),
  body('rememberMe')
    .optional()
    .isBoolean()
    .withMessage('Remember Me must be a boolean.')
    .toBoolean(),
];
