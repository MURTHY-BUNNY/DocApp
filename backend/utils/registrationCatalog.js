import mongoose from 'mongoose';
import Department from '../models/Department.js';
import Specialization from '../models/Specialization.js';
import HttpError from './HttpError.js';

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

export const LEGACY_DEPARTMENTS = ['Front Desk', 'Outpatient', 'Emergency', 'Admissions', 'Other'];

export async function resolveRegistrationCatalogValue(kind, value) {
  const isSpecialization = kind === 'specialization';
  const Model = isSpecialization ? Specialization : Department;
  const legacyValues = isSpecialization ? LEGACY_SPECIALIZATIONS : LEGACY_DEPARTMENTS;
  const field = isSpecialization ? 'specialization' : 'department';
  let item;

  if (typeof value === 'string' && mongoose.isValidObjectId(value)) {
    item = await Model.findOne({ _id: value, isActive: true }).select('_id name');
  } else if (typeof value === 'string') {
    item = await Model.findOne({
      name: { $regex: `^${value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
      isActive: true,
    }).select('_id name');
  }

  if (item) return { id: item._id, name: item.name };

  if (typeof value === 'string' && !await Model.exists({})
    && legacyValues.some(name => name.toLowerCase() === value.trim().toLowerCase())) {
    return { id: undefined, name: value.trim() };
  }
  throw new HttpError(400, `Select an active ${field}.`, field, 'REGISTRATION_CATALOG_INVALID');
}
