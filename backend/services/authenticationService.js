import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import { createPatientOtpChallenge } from './patientOtpService.js';
import { createStaffLoginOtpChallenge } from './staffOtpService.js';

const INVALID_CREDENTIALS_MESSAGE = 'Email or password is incorrect.';

export async function authenticateUser(data, loginAttemptKey) {
  const identifier = data.role === 'patient' ? data.identifier : data.email;
  const isEmail = identifier.includes('@');
  const user = await User.findOne(isEmail ? { email: identifier } : { mobile: identifier })
    .select('+passwordHash');

  if (!user || !(await bcrypt.compare(data.password, user.passwordHash)) || user.role !== data.role) {
    throw new HttpError(401, INVALID_CREDENTIALS_MESSAGE, undefined, 'INVALID_CREDENTIALS');
  }

  if (user.role === 'patient') {
    if (user.accountStatus !== 'active') {
      throw new HttpError(403, 'This account is not active. Contact DocCare support.', undefined, 'ACCOUNT_INACTIVE');
    }
    return createPatientOtpChallenge(user, loginAttemptKey);
  }

  if (user.accountStatus === 'suspended') {
    throw new HttpError(403, 'This account has been suspended. Contact DocCare support.', undefined, 'ACCOUNT_SUSPENDED');
  }
  if (user.approvalStatus === 'rejected') {
    throw new HttpError(403, 'This account has been rejected. Contact DocCare support.', undefined, 'ACCOUNT_REJECTED');
  }
  if (user.approvalStatus !== 'approved') {
    throw new HttpError(
      403,
      'Your account requires administrative approval before you can sign in.',
      undefined,
      'ACCOUNT_PENDING_APPROVAL',
    );
  }

  return createStaffLoginOtpChallenge(user, loginAttemptKey);
}
