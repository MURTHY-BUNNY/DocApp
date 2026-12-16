import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import PatientOtpChallenge from '../models/PatientOtpChallenge.js';
import PendingStaffSignup from '../models/PendingStaffSignup.js';
import User from '../models/User.js';
import DoctorProfile from '../models/DoctorProfile.js';
import HttpError from '../utils/HttpError.js';
import { resolveRegistrationCatalogValue } from '../utils/registrationCatalog.js';
import { signAccessToken } from '../utils/jwt.js';
import {
  hashPatientOtpChallenge,
  doesVerifiedMobileMatch,
  hashLoginAttemptKey,
  normalizeLoginAttemptKey,
} from './patientOtpService.js';
import { verifyMsg91AccessToken } from './msg91Service.js';

export const OTP_CHALLENGE_TTL_SECONDS = 300;
export const OTP_RESEND_COOLDOWN_SECONDS = 30;
export const OTP_MAX_RESENDS = 3;
export const OTP_MAX_VERIFICATION_ATTEMPTS = 5;

const DEVELOPMENT_TEST_OTP = '1234';

export function isDevelopmentTestOtpForStaff(email) {
  const designatedEmail = process.env.DEV_TEST_STAFF_EMAIL?.trim().toLowerCase();
  return (
    (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test')
    && process.env.DEV_TEST_OTP_ENABLED === 'true'
    && Boolean(designatedEmail)
    && email?.trim().toLowerCase() === designatedEmail
  );
}

function getStaffWidgetConfiguration(mobile) {
  const widgetId = process.env.MSG91_WIDGET_ID?.trim();
  const tokenAuth = process.env.MSG91_WIDGET_PUBLIC_TOKEN?.trim();
  if (
    !widgetId
    || !tokenAuth
    || tokenAuth === 'replace_with_domain_restricted_widget_token'
  ) {
    throw new HttpError(
      503,
      'Staff OTP verification is temporarily unavailable.',
      undefined,
      'STAFF_OTP_NOT_CONFIGURED',
    );
  }
  return { widgetId, tokenAuth, identifier: mobile };
}

function challengeExpiryError() {
  return new HttpError(
    410,
    'This verification session has expired. Sign in again to continue.',
    undefined,
    'OTP_EXPIRED',
  );
}

async function findActiveChallenge(challengeId, purpose) {
  const challenge = await PatientOtpChallenge.findOne({
    challengeHash: hashPatientOtpChallenge(challengeId),
  });
  if (!challenge || challenge.purpose !== purpose || challenge.expiresAt <= new Date()) {
    throw challengeExpiryError();
  }
  if (challenge.status !== 'pending') {
    throw new HttpError(
      409,
      'This verification session has already been used.',
      undefined,
      'OTP_ALREADY_USED',
    );
  }
  return challenge;
}

async function incrementChallengeAttempt(challengeId, purpose) {
  const now = new Date();
  const challenge = await PatientOtpChallenge.findOneAndUpdate(
    {
      challengeHash: hashPatientOtpChallenge(challengeId),
      purpose,
      status: 'pending',
      expiresAt: { $gt: now },
      verificationAttempts: { $lt: OTP_MAX_VERIFICATION_ATTEMPTS },
    },
    { $inc: { verificationAttempts: 1 } },
    { returnDocument: 'after' },
  );

  if (challenge) return challenge;

  const existing = await findActiveChallenge(challengeId, purpose);
  if (existing.verificationAttempts >= OTP_MAX_VERIFICATION_ATTEMPTS) {
    throw new HttpError(
      429,
      'The verification attempt limit has been reached. Sign in again to continue.',
      undefined,
      'OTP_ATTEMPTS_EXCEEDED',
    );
  }
  throw challengeExpiryError();
}

async function consumeChallenge(challenge) {
  const consumedChallenge = await PatientOtpChallenge.findOneAndUpdate(
    {
      _id: challenge._id,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    { $set: { status: 'used', consumedAt: new Date() } },
    { returnDocument: 'after' },
  );

  if (!consumedChallenge) {
    throw new HttpError(
      409,
      'This verification session has already been used.',
      undefined,
      'OTP_ALREADY_USED',
    );
  }
}

async function ensureDoctorProfile(user) {
  if (user.role !== 'doctor') return null;
  return DoctorProfile.findOneAndUpdate(
    { userId: user._id },
    { $setOnInsert: { userId: user._id } },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  );
}

export async function createStaffSignupOtpChallenge(data) {
  const email = data.email.trim().toLowerCase();
  const { mobile } = data;

  // Check for existing User conflicts
  const existingUser = await User.findOne({
    $or: [{ email }, { mobile }],
  }).select('email mobile');

  if (existingUser) {
    if (existingUser.email === email) {
      throw new HttpError(
        409,
        'An account with this email address already exists.',
        'email',
        'EMAIL_CONFLICT',
      );
    }
    throw new HttpError(
      409,
      'An account with this mobile number already exists.',
      'mobile',
      'MOBILE_CONFLICT',
    );
  }

  // Check for existing pending signups
  const existingPending = await PendingStaffSignup.findOne({
    $or: [{ email }, { mobile }],
  }).select('email mobile');

  if (existingPending) {
    if (existingPending.email === email) {
      throw new HttpError(
        409,
        'An account with this email address already exists.',
        'email',
        'EMAIL_CONFLICT',
      );
    }
    throw new HttpError(
      409,
      'An account with this mobile number already exists.',
      'mobile',
      'MOBILE_CONFLICT',
    );
  }

  // Resolve specialization or department
  let resolvedSpecialization;
  let resolvedDepartment;

  if (data.role === 'doctor') {
    resolvedSpecialization = await resolveRegistrationCatalogValue('specialization', data.specialization);
  } else {
    resolvedDepartment = await resolveRegistrationCatalogValue('department', data.department);
  }

  const passwordHash = await bcrypt.hash(data.password, 12);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_CHALLENGE_TTL_SECONDS * 1000);

  const pendingSignupData = {
    fullName: data.fullName,
    email,
    mobile,
    passwordHash,
    role: data.role,
    hospitalName: data.hospital,
    termsAcceptedAt: data.termsAcceptedAt || now,
    expiresAt,
  };

  if (data.role === 'doctor') {
    pendingSignupData.registrationNumber = data.registrationNumber;
    pendingSignupData.specialization = resolvedSpecialization.name;
    if (resolvedSpecialization.id) pendingSignupData.specializationId = resolvedSpecialization.id;
    if (data.qualifications) pendingSignupData.qualifications = data.qualifications;
    if (data.experience != null) pendingSignupData.experience = data.experience;
  } else {
    pendingSignupData.employeeId = data.employeeId;
    pendingSignupData.department = resolvedDepartment.name;
    if (resolvedDepartment.id) pendingSignupData.departmentId = resolvedDepartment.id;
    if (data.shiftTiming) pendingSignupData.shiftTiming = data.shiftTiming;
  }

  const pendingSignup = await PendingStaffSignup.create(pendingSignupData);

  const challengeId = randomBytes(32).toString('base64url');
  const otpMode = isDevelopmentTestOtpForStaff(email) ? 'development-test' : 'msg91';
  let widget;

  try {
    if (otpMode === 'msg91') {
      widget = getStaffWidgetConfiguration(mobile);
    }

    await PatientOtpChallenge.create({
      pendingStaffSignupId: pendingSignup._id,
      challengeHash: hashPatientOtpChallenge(challengeId),
      expiresAt,
      purpose: 'staff-signup',
      otpMode,
      staffRole: data.role,
    });
  } catch (error) {
    await PendingStaffSignup.deleteOne({ _id: pendingSignup._id });
    throw error;
  }

  return {
    requiresOtp: true,
    otpMode,
    challengeId,
    expiresInSeconds: OTP_CHALLENGE_TTL_SECONDS,
    resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    ...(widget ? { widget } : {}),
  };
}

export async function verifyStaffSignupOtpChallenge(challengeId, { accessToken, testOtp }) {
  const challenge = await incrementChallengeAttempt(challengeId, 'staff-signup');

  const pendingSignup = await PendingStaffSignup.findById(challenge.pendingStaffSignupId)
    .select('+passwordHash');

  if (!pendingSignup || pendingSignup.expiresAt <= new Date()) {
    await consumeChallenge(challenge);
    throw challengeExpiryError();
  }

  if (challenge.otpMode === 'development-test') {
    if (!isDevelopmentTestOtpForStaff(pendingSignup.email)) {
      await consumeChallenge(challenge);
      throw new HttpError(
        403,
        'Development test OTP is not enabled for this account.',
        undefined,
        'DEV_OTP_DISABLED',
      );
    }
    if (testOtp !== DEVELOPMENT_TEST_OTP) {
      throw new HttpError(401, 'The development test OTP is invalid.', undefined, 'OTP_INVALID');
    }
  } else {
    if (typeof accessToken !== 'string') {
      throw new HttpError(
        400,
        'The MSG91 verification token is required.',
        undefined,
        'OTP_REQUEST_INVALID',
      );
    }
    const verifiedMobile = await verifyMsg91AccessToken(accessToken);
    if (!doesVerifiedMobileMatch(pendingSignup.mobile, verifiedMobile)) {
      await consumeChallenge(challenge);
      throw new HttpError(
        401,
        'The verified mobile number does not match this signup.',
        undefined,
        'OTP_IDENTITY_MISMATCH',
      );
    }
  }

  // Race condition protection: re-check for duplicate email/mobile before final persistence.
  const conflict = await User.findOne({
    $or: [{ email: pendingSignup.email }, { mobile: pendingSignup.mobile }],
  }).select('+passwordHash');

  let user;
  let createdUserForThisVerification = false;
  if (conflict) {
    const isExactRecovery = conflict.role === pendingSignup.role
      && conflict.email === pendingSignup.email
      && conflict.mobile === pendingSignup.mobile
      && conflict.passwordHash === pendingSignup.passwordHash;
    if (!isExactRecovery) {
      if (conflict.email === pendingSignup.email) {
        throw new HttpError(
          409,
          'An account with this email address already exists.',
          'email',
          'EMAIL_CONFLICT',
        );
      }
      throw new HttpError(
        409,
        'An account with this mobile number already exists.',
        'mobile',
        'MOBILE_CONFLICT',
      );
    }
  } else {
    const userFields = {
      fullName: pendingSignup.fullName,
      email: pendingSignup.email,
      mobile: pendingSignup.mobile,
      passwordHash: pendingSignup.passwordHash,
      role: pendingSignup.role,
      hospitalName: pendingSignup.hospitalName,
      termsAcceptedAt: pendingSignup.termsAcceptedAt,
      approvalStatus: 'pending',
    };

    if (pendingSignup.role === 'doctor') {
      userFields.registrationNumber = pendingSignup.registrationNumber;
      userFields.specialization = pendingSignup.specialization;
      if (pendingSignup.specializationId) userFields.specializationId = pendingSignup.specializationId;
      if (pendingSignup.qualifications) userFields.qualifications = pendingSignup.qualifications;
      if (pendingSignup.experience != null) userFields.experience = pendingSignup.experience;
    } else {
      userFields.employeeId = pendingSignup.employeeId;
      userFields.department = pendingSignup.department;
      if (pendingSignup.departmentId) userFields.departmentId = pendingSignup.departmentId;
      if (pendingSignup.shiftTiming) userFields.shiftTiming = pendingSignup.shiftTiming;
    }
    user = await User.create(userFields);
    createdUserForThisVerification = true;
  }
  if (!user) user = conflict;
  if (user.role === 'doctor') {
    try {
      const profile = await ensureDoctorProfile(user);
      console.info('Doctor registration persisted.', {
        database: mongoose.connection.name,
        userId: user.id,
        profileId: profile?.id,
      });
    } catch (error) {
      if (createdUserForThisVerification) {
        await User.deleteOne({ _id: user._id, role: 'doctor', approvalStatus: 'pending' }).catch(() => {});
      }
      throw error;
    }
  }
  await consumeChallenge(challenge);
  await PendingStaffSignup.deleteOne({ _id: pendingSignup._id });
  return user;
}

export async function createStaffLoginOtpChallenge(user, loginAttemptKey) {
  const normalizedAttemptKey = normalizeLoginAttemptKey(loginAttemptKey);
  const loginAttemptKeyHash = hashLoginAttemptKey(normalizedAttemptKey);
  const challengeId = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_CHALLENGE_TTL_SECONDS * 1000);
  const otpMode = isDevelopmentTestOtpForStaff(user.email) ? 'development-test' : 'msg91';
  let widget;

  if (otpMode === 'msg91') {
    widget = getStaffWidgetConfiguration(user.mobile);
  }

  if (loginAttemptKeyHash) {
    const existing = await PatientOtpChallenge.findOne({
      loginAttemptKeyHash,
      userId: user._id,
      purpose: 'staff-login',
      status: 'pending',
      expiresAt: { $gt: now },
    });
    if (existing?.challengeId) {
      return {
        requiresOtp: true,
        otpMode: existing.otpMode,
        challengeId: existing.challengeId,
        expiresInSeconds: Math.max(0, Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 1000)),
        resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        ...(existing.otpMode === 'msg91' ? { widget } : {}),
      };
    }
    if (existing) {
      await PatientOtpChallenge.updateOne(
        { _id: existing._id, status: 'pending' },
        { $set: { status: 'used', consumedAt: now } },
      );
    }
    await PatientOtpChallenge.updateMany(
      {
        loginAttemptKeyHash,
        userId: user._id,
        purpose: 'staff-login',
        status: 'pending',
        expiresAt: { $lte: now },
      },
      { $set: { status: 'used', consumedAt: now } },
    );
    let challenge;
    try {
      challenge = await PatientOtpChallenge.create({
        challengeId,
        challengeHash: hashPatientOtpChallenge(challengeId),
        loginAttemptKeyHash,
        userId: user._id,
        expiresAt,
        purpose: 'staff-login',
        otpMode,
        staffRole: user.role,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      challenge = await PatientOtpChallenge.findOne({
        loginAttemptKeyHash,
        userId: user._id,
        purpose: 'staff-login',
        status: 'pending',
        expiresAt: { $gt: now },
      });
      if (!challenge) {
        challenge = await PatientOtpChallenge.findOneAndUpdate(
          {
            loginAttemptKeyHash,
            userId: user._id,
            purpose: 'staff-login',
          },
          {
            $set: {
              challengeId,
              challengeHash: hashPatientOtpChallenge(challengeId),
              expiresAt,
              status: 'pending',
              otpMode,
              staffRole: user.role,
              verificationAttempts: 0,
              resendCount: 0,
              initialSendCount: 0,
              initialSendAt: null,
              lastResentAt: null,
              consumedAt: null,
            },
          },
          { sort: { createdAt: -1 }, returnDocument: 'after' },
        );
      }
    }
    if (!challenge?.challengeId) {
      throw new HttpError(409, 'A verification session was superseded. Sign in again to continue.', undefined, 'OTP_ALREADY_USED');
    }
    return {
      requiresOtp: true,
      otpMode: challenge.otpMode,
      challengeId: challenge.challengeId,
      expiresInSeconds: Math.max(0, Math.ceil((challenge.expiresAt.getTime() - now.getTime()) / 1000)),
      resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      ...(challenge.otpMode === 'msg91' ? { widget } : {}),
    };
  }

  await PatientOtpChallenge.create({
    userId: user._id,
    challengeHash: hashPatientOtpChallenge(challengeId),
    expiresAt,
    purpose: 'staff-login',
    otpMode,
    staffRole: user.role,
    challengeId,
  });

  return {
    requiresOtp: true,
    otpMode,
    challengeId,
    expiresInSeconds: OTP_CHALLENGE_TTL_SECONDS,
    resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    ...(widget ? { widget } : {}),
  };
}

export async function verifyStaffLoginOtpChallenge(challengeId, { accessToken, testOtp }) {
  const challenge = await incrementChallengeAttempt(challengeId, 'staff-login');

  const user = await User.findById(challenge.userId);

  if (!user || user.role !== challenge.staffRole) {
    await consumeChallenge(challenge);
    throw new HttpError(
      403,
      'This account is not available for sign-in.',
      undefined,
      'ACCOUNT_INVALID',
    );
  }

  if (user.accountStatus === 'suspended') {
    await consumeChallenge(challenge);
    throw new HttpError(
      403,
      'This account has been suspended. Contact DocCare support.',
      undefined,
      'ACCOUNT_SUSPENDED',
    );
  }

  if (user.approvalStatus === 'rejected') {
    await consumeChallenge(challenge);
    throw new HttpError(
      403,
      'This account has been rejected. Contact DocCare support.',
      undefined,
      'ACCOUNT_REJECTED',
    );
  }

  if (user.approvalStatus !== 'approved') {
    await consumeChallenge(challenge);
    throw new HttpError(
      403,
      'Your account requires administrative approval before you can sign in.',
      undefined,
      'ACCOUNT_PENDING_APPROVAL',
    );
  }

  if (challenge.otpMode === 'development-test') {
    if (!isDevelopmentTestOtpForStaff(user.email)) {
      await consumeChallenge(challenge);
      throw new HttpError(
        403,
        'Development test OTP is not enabled for this account.',
        undefined,
        'DEV_OTP_DISABLED',
      );
    }
    if (testOtp !== DEVELOPMENT_TEST_OTP) {
      throw new HttpError(401, 'The development test OTP is invalid.', undefined, 'OTP_INVALID');
    }
  } else {
    if (typeof accessToken !== 'string') {
      throw new HttpError(
        400,
        'The MSG91 verification token is required.',
        undefined,
        'OTP_REQUEST_INVALID',
      );
    }
    const verifiedMobile = await verifyMsg91AccessToken(accessToken);
    if (!doesVerifiedMobileMatch(user.mobile, verifiedMobile)) {
      await consumeChallenge(challenge);
      throw new HttpError(
        401,
        'The verified mobile number does not match this account.',
        undefined,
        'OTP_IDENTITY_MISMATCH',
      );
    }
  }

  await consumeChallenge(challenge);
  return {
    token: signAccessToken(user),
    user,
    requiresApproval: user.approvalStatus === 'pending',
  };
}

export async function authorizeStaffOtpResend(challengeId, purpose) {
  const now = new Date();
  const eligibleBefore = new Date(now.getTime() - OTP_RESEND_COOLDOWN_SECONDS * 1000);
  const challengeHash = hashPatientOtpChallenge(challengeId);

  const updatedChallenge = await PatientOtpChallenge.findOneAndUpdate(
    {
      challengeHash,
      purpose,
      status: 'pending',
      expiresAt: { $gt: now },
      resendCount: { $lt: OTP_MAX_RESENDS },
      $or: [
        { lastResentAt: null, createdAt: { $lte: eligibleBefore } },
        { lastResentAt: { $lte: eligibleBefore } },
      ],
    },
    {
      $inc: { resendCount: 1 },
      $set: { lastResentAt: now },
    },
    { returnDocument: 'after' },
  );

  if (!updatedChallenge) {
    const challenge = await findActiveChallenge(challengeId, purpose);
    if (challenge.resendCount >= OTP_MAX_RESENDS) {
      throw new HttpError(
        429,
        'The resend limit has been reached. Sign in again to request a new code.',
        undefined,
        'OTP_RESEND_LIMIT',
      );
    }
    throw new HttpError(
      429,
      'Please wait before requesting another verification code.',
      undefined,
      'OTP_RESEND_COOLDOWN',
    );
  }

  return {
    challengeId,
    expiresInSeconds: Math.max(
      0,
      Math.ceil((updatedChallenge.expiresAt.getTime() - now.getTime()) / 1000),
    ),
    resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}
