import { matchedData, validationResult } from 'express-validator';
import User from '../models/User.js';
import AdminAuditLog from '../models/AdminAuditLog.js';
import HttpError from '../utils/HttpError.js';
import { authenticateAdmin, changeAdminPassword } from '../services/adminAuthenticationService.js';
import { AUTH_COOKIE_NAME, getAccessTokenExpiry } from '../utils/jwt.js';

function validationErrors(req, res) {
  const errors = validationResult(req);
  if (errors.isEmpty()) return false;
  res.status(400).json({
    success: false,
    code: 'ADMIN_AUTH_REQUEST_INVALID',
    message: 'Please correct the Admin authentication details and try again.',
    errors: errors.array().map(error => ({ field: error.path, message: error.msg })),
  });
  return true;
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  };
}

export async function adminLogin(req, res, next) {
  if (validationErrors(req, res)) return;
  try {
    const { email, password, rememberMe } = matchedData(req, { locations: ['body'] });
    const { token, user } = await authenticateAdmin(email, password);
    const options = cookieOptions();
    if (rememberMe) {
      const expiresAt = getAccessTokenExpiry(token);
      if (expiresAt) options.maxAge = Math.max(0, expiresAt - Date.now());
    }
    res.cookie(AUTH_COOKIE_NAME, token, options);
    res.json({
      success: true,
      authenticated: true,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminProfile(req, res, next) {
  try {
    const admin = await User.findOne({ _id: req.user.id, role: 'admin', accountStatus: 'active' })
      .select('fullName email mobile role accountStatus createdAt');
    if (!admin) throw new HttpError(404, 'Admin profile was not found.', undefined, 'ADMIN_NOT_FOUND');
    res.json({ success: true, profile: admin });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminProfile(req, res, next) {
  try {
    const body = req.body || {};
    if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'fullName')
      || typeof body.fullName !== 'string'
      || body.fullName.trim().length < 2
      || body.fullName.trim().length > 120) {
      throw new HttpError(400, 'Only a valid display name can be changed here.', undefined, 'ADMIN_PROFILE_INVALID');
    }
    const admin = await User.findOne({ _id: req.user.id, role: 'admin', accountStatus: 'active' })
      .select('fullName email mobile role accountStatus createdAt');
    if (!admin) throw new HttpError(404, 'Admin profile was not found.', undefined, 'ADMIN_NOT_FOUND');
    const previousName = admin.fullName;
    admin.fullName = body.fullName.trim();
    await admin.save();
    if (previousName !== admin.fullName) {
      await AdminAuditLog.create({
        adminId: admin._id,
        action: 'admin.profile.update',
        targetType: 'user',
        targetId: admin._id,
        changes: { previousName, currentName: admin.fullName },
      });
    }
    res.json({ success: true, profile: admin });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminPassword(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      code: 'ADMIN_AUTH_REQUEST_INVALID',
      message: 'Please correct the password details and try again.',
      errors: errors.array().map(error => ({ field: error.path, message: error.msg })),
    });
    return;
  }
  try {
    const { currentPassword, newPassword } = matchedData(req, { locations: ['body'] });
    await changeAdminPassword(req.user.id, currentPassword, newPassword);
    res.json({ success: true, message: 'Password changed. Sign in again with your new password.' });
  } catch (error) {
    next(error);
  }
}
