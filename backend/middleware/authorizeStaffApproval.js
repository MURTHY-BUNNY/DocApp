import HttpError from '../utils/HttpError.js';
import User from '../models/User.js';

const STAFF_ROLES = ['doctor', 'receptionist'];

// Routes that pending staff are permitted to access (profile-only, non-operational)
const PROFILE_ONLY_PATHS = new Set([
  '/api/doctors/me',
  '/api/receptionists/me',
  '/me',
  '/dashboard',
]);

export default function authorizeStaffApproval(options = {}) {
  const { requireApproval = false } = options;

  return async (req, res, next) => {
    if (!req.user) {
      next(new HttpError(401, 'Authentication is required.', undefined, 'TOKEN_MISSING'));
      return;
    }

    // Always read approval status from the database - never trust JWT claims
    const user = await User.findById(req.user.id)
      .select('role approvalStatus accountStatus authVersion');

    if (!user) {
      next(new HttpError(401, 'Authentication token is invalid.', undefined, 'TOKEN_INVALID'));
      return;
    }

    if ((user.authVersion ?? 0) !== req.user.authVersion) {
      next(new HttpError(401, 'Your session has expired. Sign in again to continue.', undefined, 'TOKEN_REVOKED'));
      return;
    }

    // Block suspended accounts
    if (user.accountStatus === 'suspended') {
      next(new HttpError(403, 'This account has been suspended. Contact DocCare support.', undefined, 'ACCOUNT_SUSPENDED'));
      return;
    }

    // Block rejected accounts
    if (user.approvalStatus === 'rejected') {
      next(new HttpError(403, 'This account has been rejected. Contact DocCare support.', undefined, 'ACCOUNT_REJECTED'));
      return;
    }

    // For staff, enforce approval requirements on operational routes
    if (STAFF_ROLES.includes(user.role)) {
      req.user.approvalStatus = user.approvalStatus;
      req.user.accountStatus = user.accountStatus;

      if (requireApproval && user.approvalStatus !== 'approved') {
        next(new HttpError(
          403,
          'Your account requires administrative approval before accessing this feature.',
          undefined,
          'ACCOUNT_PENDING_APPROVAL',
        ));
        return;
      }

      // Pending staff can only access profile-only routes
      if (user.approvalStatus === 'pending' && !PROFILE_ONLY_PATHS.has(req.path)) {
        next(new HttpError(
          403,
          'Your account is awaiting administrative approval. Hospital operations are restricted until approval.',
          undefined,
          'ACCOUNT_PENDING_APPROVAL',
        ));
        return;
      }
    }

    next();
  };
}