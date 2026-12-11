import HttpError from '../utils/HttpError.js';
import { USER_ROLES } from '../utils/jwt.js';
import User from '../models/User.js';

export default function authorizeRoles(...allowedRoles) {
  if (allowedRoles.length === 0 || allowedRoles.some(role => !USER_ROLES.includes(role))) {
    throw new TypeError('authorizeRoles requires one or more valid user roles.');
  }

  return async (req, res, next) => {
    if (!req.user) {
      next(new HttpError(401, 'Authentication is required.', undefined, 'TOKEN_MISSING'));
      return;
    }
    try {
      const user = await User.findById(req.user.id).select('role accountStatus approvalStatus authVersion');
      if (!user) {
        next(new HttpError(401, 'Authentication token is invalid.', undefined, 'TOKEN_INVALID'));
        return;
      }
      if (user.role !== req.user.role) {
        next(new HttpError(403, 'You are not authorized to access this resource.', undefined, 'ROLE_FORBIDDEN'));
        return;
      }
      if ((user.authVersion ?? 0) !== req.user.authVersion) {
        next(new HttpError(401, 'Your session has expired. Sign in again to continue.', undefined, 'TOKEN_REVOKED'));
        return;
      }
      if (user?.accountStatus === 'suspended') {
        next(new HttpError(403, 'This account has been suspended.', undefined, 'ACCOUNT_SUSPENDED'));
        return;
      }
      if (!allowedRoles.includes(req.user.role)) {
        next(new HttpError(403, 'You are not authorized to access this resource.', undefined, 'ROLE_FORBIDDEN'));
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
