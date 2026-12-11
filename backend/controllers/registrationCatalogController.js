import Department from '../models/Department.js';
import Specialization from '../models/Specialization.js';
import { LEGACY_DEPARTMENTS, LEGACY_SPECIALIZATIONS } from '../utils/registrationCatalog.js';

async function listActiveCatalog(Model, legacyNames) {
  const items = await Model.find({ isActive: true }).select('name').sort({ name: 1 }).lean();
  if (items.length || await Model.exists({})) {
    return items.map(({ _id, name }) => ({ id: _id, name }));
  }
  return legacyNames.map(name => ({ id: null, name }));
}

export async function listRegistrationSpecializations(_req, res, next) {
  try {
    const items = await listActiveCatalog(Specialization, LEGACY_SPECIALIZATIONS);
    res.json({ success: true, items });
  } catch (error) {
    next(error);
  }
}

export async function listRegistrationDepartments(_req, res, next) {
  try {
    const items = await listActiveCatalog(Department, LEGACY_DEPARTMENTS);
    res.json({ success: true, items });
  } catch (error) {
    next(error);
  }
}
