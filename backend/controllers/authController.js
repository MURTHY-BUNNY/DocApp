import { matchedData, validationResult } from 'express-validator';
import { authenticateUser } from '../services/authenticationService.js';
import {
  authorizeLoginOtpSend,
  authorizePatientOtpResend,
  createPatientSignupOtpChallenge,
  verifyPatientOtpChallenge,
  verifyPatientSignupOtpChallenge,
} from '../services/patientOtpService.js';
import {
  authorizeStaffOtpResend,
  createStaffSignupOtpChallenge,
  verifyStaffLoginOtpChallenge,
  verifyStaffSignupOtpChallenge,
} from '../services/staffOtpService.js';
import User from '../models/User.js';
import {
  AUTH_COOKIE_NAME,
  getAccessTokenExpiry,
  signAccessToken,
} from '../utils/jwt.js';

function toPublicUser(user) {
  const result = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    createdAt: user.createdAt,
  };

  if (user.role === 'doctor') {
    Object.assign(result, {
      registrationNumber: user.registrationNumber,
      specialization: user.specialization,
      qualifications: user.qualifications,
      experience: user.experience,
      hospital: user.hospitalName,
      approvalStatus: user.approvalStatus,
    });
  } else if (user.role === 'receptionist') {
    Object.assign(result, {
      employeeId: user.employeeId,
      department: user.department,
      hospital: user.hospitalName,
      shiftTiming: user.shiftTiming,
      approvalStatus: user.approvalStatus,
    });
  } else {
    Object.assign(result, {
      dateOfBirth: user.dateOfBirth,
      gender: user.gender,
      accountStatus: user.accountStatus,
    });
  }

  return result;
}

export async function signup(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'Please correct the registration details and try again.',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const data = matchedData(req, { locations: ['body'] });

    if (data.role === 'patient') {
      const challenge = await createPatientSignupOtpChallenge(data);
      res.status(202).json({
        success: true,
        message: 'Verify your mobile number to complete patient registration.',
        ...challenge,
      });
      return;
    }

    if (data.role === 'doctor' || data.role === 'receptionist') {
      const challenge = await createStaffSignupOtpChallenge(data);
      res.status(202).json({
        success: true,
        message: 'Verify your mobile number to complete registration.',
        ...challenge,
      });
      return;
    }

    // Fallback — should not be reached given validation, but kept for safety
    res.status(400).json({ success: false, message: 'Invalid role.' });
  } catch (error) {
    next(error);
  }
}

export async function verifyPatientSignupOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The patient signup verification details are invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId, accessToken, testOtp } = matchedData(req, { locations: ['body'] });
    const user = await verifyPatientSignupOtpChallenge(challengeId, { accessToken, testOtp });
    res.status(201).json({
      success: true,
      message: 'Your patient account has been created. You can now sign in.',
      user: toPublicUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyStaffSignupOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The staff signup verification details are invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId, accessToken, testOtp } = matchedData(req, { locations: ['body'] });
    const user = await verifyStaffSignupOtpChallenge(challengeId, { accessToken, testOtp });
    res.status(201).json({
      success: true,
      message: 'Your account has been created. It is awaiting Admin approval before you can access your dashboard.',
      user: toPublicUser(user),
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'Please enter valid sign-in details and try again.',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const data = matchedData(req, { locations: ['body'] });
    const authentication = await authenticateUser(data, req.get('x-doccare-login-attempt'));
    if (authentication.requiresOtp) {
      res.status(200).json({
        success: true,
        authenticated: false,
        requiresOtp: true,
        otpMode: authentication.otpMode,
        challengeId: authentication.challengeId,
        expiresInSeconds: authentication.expiresInSeconds,
        resendAfterSeconds: authentication.resendAfterSeconds,
        widget: authentication.widget,
      });
      return;
    }

    // This branch is retained for any future non-OTP roles, but should not be
    // reached for patient/doctor/receptionist with the current implementation.
    const { token, user, requiresApproval } = authentication;
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    };
    if (data.rememberMe) {
      const expiresAt = getAccessTokenExpiry(token);
      if (expiresAt) cookieOptions.maxAge = Math.max(0, expiresAt - Date.now());
    }

    res.cookie(AUTH_COOKIE_NAME, token, cookieOptions);
    res.status(200).json({
      success: true,
      authenticated: true,
      requiresApproval,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        ...(user.role !== 'patient' && { approvalStatus: user.approvalStatus }),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyPatientOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The patient verification details are invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId, accessToken, testOtp } = matchedData(req, { locations: ['body'] });
    const user = await verifyPatientOtpChallenge(challengeId, { accessToken, testOtp });
    const token = signAccessToken(user);

    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
    res.status(200).json({
      success: true,
      authenticated: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyStaffLoginOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The staff verification details are invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId, accessToken, testOtp } = matchedData(req, { locations: ['body'] });
    const { token, user, requiresApproval } = await verifyStaffLoginOtpChallenge(
      challengeId,
      { accessToken, testOtp },
    );

    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
    res.status(200).json({
      success: true,
      authenticated: true,
      requiresApproval,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        approvalStatus: user.approvalStatus,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getSession(req, res, next) {
  try {
    const user = await User.findById(req.user.id)
      .select('fullName email mobile role approvalStatus accountStatus authVersion');
    const accountIsActive = user
      && user.role === req.user.role
      && (user.authVersion ?? 0) === req.user.authVersion
      && (user.role === 'patient'
        ? user.accountStatus === 'active'
        : user.approvalStatus !== 'rejected' && user.accountStatus !== 'suspended');

    if (!accountIsActive) {
      res.clearCookie(AUTH_COOKIE_NAME, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
      res.status(401).json({
        success: false,
        authenticated: false,
        code: 'SESSION_INVALID',
        message: 'This account is no longer authorized. Sign in again to continue.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      authenticated: true,
      requiresApproval: user.role !== 'patient' && user.approvalStatus === 'pending',
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        ...(user.role !== 'patient' && { approvalStatus: user.approvalStatus }),
      },
    });
  } catch (error) {
    next(error);
  }
}

export function signout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
  res.status(204).end();
}

export async function authorizeLoginOtpSendRequest(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The verification session is invalid or has expired.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId, purpose } = matchedData(req, { locations: ['body'] });
    const authorization = await authorizeLoginOtpSend(challengeId, purpose);
    res.status(200).json({
      success: true,
      ...authorization,
    });
  } catch (error) {
    next(error);
  }
}

export async function resendPatientOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The patient verification session is invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId } = matchedData(req, { locations: ['body'] });
    const challenge = await authorizePatientOtpResend(challengeId);
    res.status(200).json({
      success: true,
      ...challenge,
    });
  } catch (error) {
    next(error);
  }
}

export async function resendPatientSignupOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The patient signup verification session is invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId } = matchedData(req, { locations: ['body'] });
    const challenge = await authorizePatientOtpResend(challengeId, 'signup');
    res.status(200).json({
      success: true,
      ...challenge,
    });
  } catch (error) {
    next(error);
  }
}

export async function resendStaffOtp(req, res, next) {
  const validationErrors = validationResult(req);
  if (!validationErrors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'The staff verification session is invalid.',
      code: 'OTP_REQUEST_INVALID',
      errors: validationErrors.array().map(error => ({
        field: error.path,
        message: error.msg,
      })),
    });
    return;
  }

  try {
    const { challengeId, purpose } = matchedData(req, { locations: ['body'] });
    const challenge = await authorizeStaffOtpResend(challengeId, purpose);
    res.status(200).json({
      success: true,
      ...challenge,
    });
  } catch (error) {
    next(error);
  }
}
