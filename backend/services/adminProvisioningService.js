import bcrypt from 'bcryptjs';
import Department from '../models/Department.js';
import Specialization from '../models/Specialization.js';
import User from '../models/User.js';

const PASSWORD_ROUNDS = 12;

export const LEGACY_SPECIALIZATIONS = [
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

export const LEGACY_DEPARTMENTS = [
  'Front Desk',
  'Outpatient',
  'Emergency',
  'Admissions',
  'Other',
];

function catalogKey(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export async function provisionAdmin(data, { allowAdditionalAdmins = false } = {}) {
  const existingAdminCount = await User.countDocuments({ role: 'admin' });
  if (existingAdminCount > 0 && !allowAdditionalAdmins) {
    throw new Error('An Admin account already exists. Use the explicit additional-admin option to provision another account.');
  }

  const normalizedEmail = data.email.trim().toLowerCase();
  const emailExists = await User.exists({ email: normalizedEmail });
  if (emailExists) throw new Error('An account already uses that email address.');

  const passwordHash = await bcrypt.hash(data.password, PASSWORD_ROUNDS);
  try {
    return await User.create({
      fullName: data.fullName.trim(),
      email: normalizedEmail,
      mobile: data.mobile,
      passwordHash,
      role: 'admin',
      termsAcceptedAt: new Date(),
      accountStatus: 'active',
      authVersion: 0,
      isInitialAdmin: existingAdminCount === 0,
    });
  } catch (error) {
    if (error?.code === 11000) throw new Error('An Admin or account with those details already exists.');
    throw error;
  }
}

export async function seedLegacyMasterData(adminId) {
  await Promise.all([
    Specialization.bulkWrite(LEGACY_SPECIALIZATIONS.map(name => ({
      updateOne: {
        filter: { key: catalogKey(name) },
        update: {
          $setOnInsert: { name, key: catalogKey(name), isActive: true, createdBy: adminId },
        },
        upsert: true,
      },
    }))),
    Department.bulkWrite(LEGACY_DEPARTMENTS.map(name => ({
      updateOne: {
        filter: { key: catalogKey(name) },
        update: {
          $setOnInsert: { name, key: catalogKey(name), isActive: true, createdBy: adminId },
        },
        upsert: true,
      },
    }))),
  ]);
}
