import { createHash, randomBytes } from 'node:crypto';
import PendingPatientSignup from '../models/PendingPatientSignup.js';
import PatientOtpChallenge from '../models/PatientOtpChallenge.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import normalizeMobileNumber from '../utils/normalizeMobileNumber.js';
import { createPendingPatientSignup, registerPatientFromPendingSignup } from './registrationService.js';
import { normalizeVerifiedPatientMobile, verifyMsg91AccessToken } from './msg91Service.js';

export const OTP_CHALLENGE_TTL_SECONDS = 300;
export const OTP_RESEND_COOLDOWN_SECONDS = 30;
export const OTP_MAX_RESENDS = 3;
export const OTP_MAX_VERIFICATION_ATTEMPTS = 5;

const OTP_CONFIGURATION_ERROR = 'Patient OTP verification is not configured. Contact DocCare support.';
const DEVELOPMENT_TEST_OTP = '1234';

export function isDevelopmentTestOtpEnabled() {
  return process.env.NODE_ENV === 'development'
    && process.env.DEV_TEST_OTP_ENABLED === 'true';
}

export function isDevelopmentTestOtpForEmail(email) {
  const designatedEmail = process.env.DEV_TEST_PATIENT_EMAIL?.trim().toLowerCase();
  return isDevelopmentTestOtpEnabled()
    && Boolean(designatedEmail)
    && email?.trim().toLowerCase() === designatedEmail;
}

function isDesignatedDevelopmentPatient(user) {
  return user?.role === 'patient' && isDevelopmentTestOtpForEmail(user.email);
}

export function hashPatientOtpChallenge(challengeId) {
  return createHash('sha256').update(challengeId).digest('hex');
}

export function normalizeLoginAttemptKey(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

export function hashLoginAttemptKey(value) {
  const normalized = normalizeLoginAttemptKey(value);
  return normalized ? createHash('sha256').update(`doccare-login-attempt-v2:${normalized}`).digest('hex') : null;
}

function getWidgetConfiguration(identifier) {
  const widgetId = process.env.MSG91_WIDGET_ID?.trim();
  const tokenAuth = process.env.MSG91_WIDGET_PUBLIC_TOKEN?.trim();
  if (!widgetId || !tokenAuth || tokenAuth === 'replace_with_domain_restricted_widget_token') {
    throw new HttpError(503, OTP_CONFIGURATION_ERROR, undefined, 'PATIENT_OTP_NOT_CONFIGURED');
  }
  return { widgetId, tokenAuth, identifier };
}

export function doesVerifiedMobileMatch(patientMobile, verifiedMobile) {
  const expected = normalizeVerifiedPatientMobile(normalizeMobileNumber(patientMobile));
  const verified = normalizeVerifiedPatientMobile(verifiedMobile);
  return Boolean(expected && verified && expected === verified);
}

function challengeExpiryError() {
  return new HttpError(410, 'This verification session has expired. Sign in again to continue.', undefined, 'OTP_EXPIRED');
}

export async function createPatientOtpChallenge(user, loginAttemptKey) {
  const normalizedAttemptKey = normalizeLoginAttemptKey(loginAttemptKey);
  const loginAttemptKeyHash = hashLoginAttemptKey(normalizedAttemptKey);
  const challengeId = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_CHALLENGE_TTL_SECONDS * 1000);
  const otpMode = isDesignatedDevelopmentPatient(user) ? 'development-test' : 'msg91';
  const widget = otpMode === 'msg91' ? getWidgetConfiguration(user.mobile) : undefined;

  if (loginAttemptKeyHash) {
    const existing = await PatientOtpChallenge.findOne({
      loginAttemptKeyHash,
      userId: user._id,
      purpose: 'login',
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
        purpose: 'login',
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
        purpose: 'login',
        otpMode,
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      challenge = await PatientOtpChallenge.findOne({
        loginAttemptKeyHash,
        userId: user._id,
        purpose: 'login',
        status: 'pending',
        expiresAt: { $gt: now },
      });
      if (!challenge) {
        challenge = await PatientOtpChallenge.findOneAndUpdate(
          {
            loginAttemptKeyHash,
            userId: user._id,
            purpose: 'login',
          },
          {
            $set: {
              challengeId,
              challengeHash: hashPatientOtpChallenge(challengeId),
              expiresAt,
              status: 'pending',
              otpMode,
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
    purpose: 'login',
    otpMode,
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

export async function createPatientSignupOtpChallenge(data) {
  const challengeId = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_CHALLENGE_TTL_SECONDS * 1000);
  const otpMode = isDevelopmentTestOtpForEmail(data.email) ? 'development-test' : 'msg91';
  const pendingSignup = await createPendingPatientSignup(data, expiresAt);
  let widget;

  try {
    widget = otpMode === 'msg91' ? getWidgetConfiguration(data.mobile) : undefined;
    await PatientOtpChallenge.create({
      pendingSignupId: pendingSignup._id,
      challengeHash: hashPatientOtpChallenge(challengeId),
      expiresAt,
      purpose: 'signup',
      otpMode,
    });
  } catch (error) {
    await PendingPatientSignup.deleteOne({ _id: pendingSignup._id });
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

async function findActiveChallenge(challengeId, purpose = 'login') {
  const challenge = await PatientOtpChallenge.findOne({
    challengeHash: hashPatientOtpChallenge(challengeId),
  });
  if (!challenge || challenge.purpose !== purpose || challenge.expiresAt <= new Date()) {
    throw challengeExpiryError();
  }
  if (challenge.status !== 'pending') {
    throw new HttpError(409, 'This verification session has already been used.', undefined, 'OTP_ALREADY_USED');
  }
  return challenge;
}

async function incrementChallengeAttempt(challengeId, purpose) {
  const now = new Date();
  const challenge = await PatientOtpChallenge.findOneAndUpdate({
    challengeHash: hashPatientOtpChallenge(challengeId),
    purpose,
    status: 'pending',
    expiresAt: { $gt: now },
    verificationAttempts: { $lt: OTP_MAX_VERIFICATION_ATTEMPTS },
  }, {
    $inc: { verificationAttempts: 1 },
  }, { returnDocument: 'after' });

  if (challenge) return challenge;
  const existing = await findActiveChallenge(challengeId, purpose);
  if (existing.verificationAttempts >= OTP_MAX_VERIFICATION_ATTEMPTS) {
    throw new HttpError(429, 'The verification attempt limit has been reached. Sign in again to continue.', undefined, 'OTP_ATTEMPTS_EXCEEDED');
  }
  throw challengeExpiryError();
}

async function consumeChallenge(challenge) {
  const consumedChallenge = await PatientOtpChallenge.findOneAndUpdate({
    _id: challenge._id,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }, {
    $set: { status: 'used', consumedAt: new Date() },
  }, { returnDocument: 'after' });

  if (!consumedChallenge) {
    throw new HttpError(409, 'This verification session has already been used.', undefined, 'OTP_ALREADY_USED');
  }
}

export async function authorizeLoginOtpSend(challengeId, purpose) {
  const now = new Date();
  const challengeHash = hashPatientOtpChallenge(challengeId);
  const authorized = await PatientOtpChallenge.findOneAndUpdate(
    {
      challengeHash,
      purpose,
      status: 'pending',
      expiresAt: { $gt: now },
      initialSendCount: 0,
    },
    {
      $set: { initialSendAt: now },
      $inc: { initialSendCount: 1 },
    },
    { returnDocument: 'after' },
  );

  if (authorized) {
    return { sendAuthorized: true, alreadySent: false };
  }

  const existing = await findActiveChallenge(challengeId, purpose);
  if (existing.initialSendCount > 0) {
    return { sendAuthorized: false, alreadySent: true };
  }
  throw challengeExpiryError();
}

export async function authorizePatientOtpResend(challengeId, purpose = 'login') {
  const now = new Date();
  const eligibleBefore = new Date(now.getTime() - OTP_RESEND_COOLDOWN_SECONDS * 1000);
  const challengeHash = hashPatientOtpChallenge(challengeId);
  const updatedChallenge = await PatientOtpChallenge.findOneAndUpdate({
    challengeHash,
    purpose,
    status: 'pending',
    expiresAt: { $gt: now },
    resendCount: { $lt: OTP_MAX_RESENDS },
    $or: [
      { lastResentAt: null, createdAt: { $lte: eligibleBefore } },
      { lastResentAt: { $lte: eligibleBefore } },
    ],
  }, {
    $inc: { resendCount: 1 },
    $set: { lastResentAt: now },
  }, { returnDocument: 'after' });

  if (!updatedChallenge) {
    const challenge = await findActiveChallenge(challengeId, purpose);
    if (challenge.resendCount >= OTP_MAX_RESENDS) {
      throw new HttpError(429, 'The resend limit has been reached. Sign in again to request a new code.', undefined, 'OTP_RESEND_LIMIT');
    }
    throw new HttpError(429, 'Please wait before requesting another verification code.', undefined, 'OTP_RESEND_COOLDOWN');
  }

  return {
    challengeId,
    expiresInSeconds: Math.max(0, Math.ceil((updatedChallenge.expiresAt.getTime() - now.getTime()) / 1000)),
    resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export async function verifyPatientOtpChallenge(challengeId, { accessToken, testOtp }) {
  const challenge = await incrementChallengeAttempt(challengeId, 'login');

  const user = await User.findById(challenge.userId);
  if (!user || user.role !== 'patient' || user.accountStatus !== 'active') {
    await consumeChallenge(challenge);
    throw new HttpError(403, 'This patient account is not available for sign-in.', undefined, 'ACCOUNT_INACTIVE');
  }

  if (challenge.otpMode === 'development-test') {
    if (!isDesignatedDevelopmentPatient(user)) {
      await consumeChallenge(challenge);
      throw new HttpError(403, 'Development test OTP is not enabled for this account.', undefined, 'DEV_OTP_DISABLED');
    }
    if (testOtp !== DEVELOPMENT_TEST_OTP) {
      throw new HttpError(401, 'The development test OTP is invalid.', undefined, 'OTP_INVALID');
    }
  } else {
    if (typeof accessToken !== 'string') {
      throw new HttpError(400, 'The MSG91 verification token is required.', undefined, 'OTP_REQUEST_INVALID');
    }
    const verifiedMobile = await verifyMsg91AccessToken(accessToken);
    if (!doesVerifiedMobileMatch(user.mobile, verifiedMobile)) {
      await consumeChallenge(challenge);
      throw new HttpError(401, 'The verified mobile number does not match this patient account.', undefined, 'OTP_IDENTITY_MISMATCH');
    }
  }

  await consumeChallenge(challenge);
  return user;
}

export async function verifyPatientSignupOtpChallenge(challengeId, { accessToken, testOtp }) {
  const challenge = await incrementChallengeAttempt(challengeId, 'signup');
  const pendingSignup = await PendingPatientSignup.findById(challenge.pendingSignupId)
    .select('+passwordHash');

  if (!pendingSignup || pendingSignup.expiresAt <= new Date()) {
    await consumeChallenge(challenge);
    throw challengeExpiryError();
  }

  if (challenge.otpMode === 'development-test') {
    if (!isDevelopmentTestOtpForEmail(pendingSignup.email)) {
      await consumeChallenge(challenge);
      throw new HttpError(403, 'Development test OTP is not enabled for this account.', undefined, 'DEV_OTP_DISABLED');
    }
    if (testOtp !== DEVELOPMENT_TEST_OTP) {
      throw new HttpError(401, 'The development test OTP is invalid.', undefined, 'OTP_INVALID');
    }
  } else {
    if (typeof accessToken !== 'string') {
      throw new HttpError(400, 'The MSG91 verification token is required.', undefined, 'OTP_REQUEST_INVALID');
    }
    const verifiedMobile = await verifyMsg91AccessToken(accessToken);
    if (!doesVerifiedMobileMatch(pendingSignup.mobile, verifiedMobile)) {
      await consumeChallenge(challenge);
      throw new HttpError(401, 'The verified mobile number does not match this signup.', undefined, 'OTP_IDENTITY_MISMATCH');
    }
  }

  const user = await registerPatientFromPendingSignup(pendingSignup);
  await consumeChallenge(challenge);
  await PendingPatientSignup.deleteOne({ _id: pendingSignup._id });
  return user;
}
