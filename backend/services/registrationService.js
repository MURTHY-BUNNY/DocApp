import bcrypt from 'bcryptjs';
import PendingPatientSignup from '../models/PendingPatientSignup.js';
import User from '../models/User.js';
import { resolveRegistrationCatalogValue } from '../utils/registrationCatalog.js';
import HttpError from '../utils/HttpError.js';

const PASSWORD_ROUNDS = 12;

function getRoleFields(data) {
  switch (data.role) {
    case 'doctor':
      return {
        registrationNumber: data.registrationNumber,
        specialization: data.specialization,
        qualifications: data.qualifications,
        experience: data.experience,
        hospitalName: data.hospital,
      };
    case 'receptionist':
      return {
        employeeId: data.employeeId,
        department: data.department,
        hospitalName: data.hospital,
        shiftTiming: data.shiftTiming,
      };
    case 'patient':
      return {
        dateOfBirth: data.dateOfBirth,
        gender: data.gender,
      };
    default:
      throw new HttpError(400, 'Role must be doctor, receptionist, or patient.', 'role');
  }
}

function duplicateKeyError(error) {
  if (error?.code !== 11000) return null;
  const field = Object.keys(error.keyPattern || error.keyValue || {})[0];
  if (field === 'email') return new HttpError(409, 'An account with this email address already exists.', 'email');
  if (field === 'mobile') return new HttpError(409, 'An account with this mobile number already exists.', 'mobile');
  return new HttpError(409, 'An account with these details already exists.');
}

async function assertNoExistingUser(email, mobile) {
  const normalizedEmail = email.toLowerCase();
  const existingUser = await User.findOne({
    $or: [{ email: normalizedEmail }, { mobile }],
  }).select('email mobile');

  if (existingUser?.email === normalizedEmail) {
    throw new HttpError(409, 'An account with this email address already exists.', 'email');
  }
  if (existingUser?.mobile === mobile) {
    throw new HttpError(409, 'An account with this mobile number already exists.', 'mobile');
  }
}

async function createUser(data, passwordHash, roleFields = getRoleFields(data)) {
  const userData = {
    fullName: data.fullName,
    email: data.email.toLowerCase(),
    mobile: data.mobile,
    passwordHash,
    role: data.role,
    termsAcceptedAt: data.termsAcceptedAt || new Date(),
    ...roleFields,
  };

  try {
    return await User.create(userData);
  } catch (error) {
    throw duplicateKeyError(error) || error;
  }
}

export async function createPendingPatientSignup(data, expiresAt) {
  const email = data.email.toLowerCase();
  await assertNoExistingUser(email, data.mobile);
  const passwordHash = await bcrypt.hash(data.password, PASSWORD_ROUNDS);

  return PendingPatientSignup.create({
    fullName: data.fullName,
    email,
    mobile: data.mobile,
    passwordHash,
    dateOfBirth: data.dateOfBirth,
    gender: data.gender,
    termsAcceptedAt: new Date(),
    expiresAt,
  });
}

export async function registerPatientFromPendingSignup(pendingSignup) {
  const data = {
    fullName: pendingSignup.fullName,
    email: pendingSignup.email,
    mobile: pendingSignup.mobile,
    role: 'patient',
    dateOfBirth: pendingSignup.dateOfBirth,
    gender: pendingSignup.gender,
    termsAcceptedAt: pendingSignup.termsAcceptedAt,
  };
  const existing = await User.findOne({
    $or: [{ email: data.email }, { mobile: data.mobile }],
  }).select('+passwordHash');
  if (existing) {
    const isExactRecovery = existing.role === 'patient'
      && existing.email === data.email
      && existing.mobile === data.mobile
      && existing.passwordHash === pendingSignup.passwordHash;
    if (isExactRecovery) return existing;
    if (existing.email === data.email) {
      throw new HttpError(409, 'An account with this email address already exists.', 'email');
    }
    throw new HttpError(409, 'An account with this mobile number already exists.', 'mobile');
  }
  return createUser(data, pendingSignup.passwordHash);
}

export async function registerUser(data) {
  if (data.role === 'patient') {
    throw new HttpError(400, 'Patient accounts must verify their mobile number before registration.', 'role');
  }
  const roleFields = getRoleFields(data);
  if (data.role === 'doctor') {
    const specialization = await resolveRegistrationCatalogValue('specialization', data.specialization);
    roleFields.specialization = specialization.name;
    roleFields.specializationId = specialization.id;
  } else if (data.role === 'receptionist') {
    const department = await resolveRegistrationCatalogValue('department', data.department);
    roleFields.department = department.name;
    roleFields.departmentId = department.id;
  }
  const email = data.email.toLowerCase();
  await assertNoExistingUser(email, data.mobile);
  const passwordHash = await bcrypt.hash(data.password, PASSWORD_ROUNDS);
  return createUser(data, passwordHash, roleFields);
}
