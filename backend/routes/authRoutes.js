import { Router } from 'express';
import {
  getSession,
  login,
  resendPatientOtp,
  resendPatientSignupOtp,
  signout,
  signup,
  verifyPatientSignupOtp,
  verifyPatientOtp,
} from '../controllers/authController.js';
import {
  loginRateLimiter,
  otpResendRateLimiter,
  otpVerificationRateLimiter,
  signupRateLimiter,
} from '../middleware/authRateLimiters.js';
import authenticateToken from '../middleware/authenticateToken.js';
import { loginValidation } from '../middleware/loginValidation.js';
import {
  resendPatientOtpValidation,
  verifyPatientOtpValidation,
} from '../middleware/patientOtpValidation.js';
import { signupValidation } from '../middleware/signupValidation.js';

const router = Router();

router.post('/signup', signupRateLimiter, signupValidation, signup);
router.post('/signup/verify-otp', otpVerificationRateLimiter, verifyPatientOtpValidation, verifyPatientSignupOtp);
router.post('/signup/resend-otp', otpResendRateLimiter, resendPatientOtpValidation, resendPatientSignupOtp);
router.post(['/login', '/signin'], loginRateLimiter, loginValidation, login);
router.get('/session', authenticateToken, getSession);
router.post('/signout', signout);
router.post('/verify-otp', otpVerificationRateLimiter, verifyPatientOtpValidation, verifyPatientOtp);
router.post('/resend-otp', otpResendRateLimiter, resendPatientOtpValidation, resendPatientOtp);

export default router;
