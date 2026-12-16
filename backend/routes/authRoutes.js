import { Router } from 'express';
import {
  authorizeLoginOtpSendRequest,
  getSession,
  login,
  resendPatientOtp,
  resendPatientSignupOtp,
  resendStaffOtp,
  signout,
  signup,
  verifyPatientOtp,
  verifyPatientSignupOtp,
  verifyStaffLoginOtp,
  verifyStaffSignupOtp,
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
  authorizeLoginOtpSendValidation,
  resendPatientOtpValidation,
  verifyPatientOtpValidation,
} from '../middleware/patientOtpValidation.js';
import {
  resendStaffOtpValidation,
  verifyStaffOtpValidation,
} from '../middleware/staffOtpValidation.js';
import { signupValidation } from '../middleware/signupValidation.js';

const router = Router();

router.post('/signup', signupRateLimiter, signupValidation, signup);
router.post('/signup/verify-otp', otpVerificationRateLimiter, verifyPatientOtpValidation, verifyPatientSignupOtp);
router.post('/signup/resend-otp', otpResendRateLimiter, resendPatientOtpValidation, resendPatientSignupOtp);
router.post('/signup/verify-staff-otp', otpVerificationRateLimiter, verifyStaffOtpValidation, verifyStaffSignupOtp);
router.post('/signup/resend-staff-otp', otpResendRateLimiter, resendStaffOtpValidation, resendStaffOtp);
router.post(['/login', '/signin'], loginRateLimiter, loginValidation, login);
router.get('/session', authenticateToken, getSession);
router.post('/signout', signout);
router.post('/authorize-login-otp-send', otpVerificationRateLimiter, authorizeLoginOtpSendValidation, authorizeLoginOtpSendRequest);
router.post('/verify-otp', otpVerificationRateLimiter, verifyPatientOtpValidation, verifyPatientOtp);
router.post('/resend-otp', otpResendRateLimiter, resendPatientOtpValidation, resendPatientOtp);
router.post('/verify-staff-otp', otpVerificationRateLimiter, verifyStaffOtpValidation, verifyStaffLoginOtp);
router.post('/resend-staff-otp', otpResendRateLimiter, resendStaffOtpValidation, resendStaffOtp);

export default router;
