import bcrypt from 'bcryptjs';
import AdminAuditLog from '../models/AdminAuditLog.js';
import User from '../models/User.js';
import HttpError from '../utils/HttpError.js';
import { signAccessToken } from '../utils/jwt.js';

const PASSWORD_ROUNDS = 12;

export async function authenticateAdmin(email, password) {
  const user = await User.findOne({ email: email.toLowerCase(), role: 'admin' })
    .select('+passwordHash authVersion accountStatus fullName email role');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Email or password is incorrect.', undefined, 'INVALID_CREDENTIALS');
  }
  if (user.accountStatus !== 'active') {
    throw new HttpError(403, 'This Admin account is inactive. Contact DocCare support.', undefined, 'ACCOUNT_INACTIVE');
  }
  return { token: signAccessToken(user), user };
}

export async function changeAdminPassword(userId, currentPassword, newPassword) {
  const user = await User.findOne({ _id: userId, role: 'admin', accountStatus: 'active' })
    .select('+passwordHash authVersion');
  if (!user) throw new HttpError(404, 'Admin account was not found.', undefined, 'ADMIN_NOT_FOUND');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'The current password is incorrect.', 'currentPassword', 'CURRENT_PASSWORD_INVALID');
  }
  if (await bcrypt.compare(newPassword, user.passwordHash)) {
    throw new HttpError(400, 'Choose a new password that differs from the current password.', 'newPassword', 'PASSWORD_UNCHANGED');
  }

  user.passwordHash = await bcrypt.hash(newPassword, PASSWORD_ROUNDS);
  user.authVersion = (user.authVersion ?? 0) + 1;
  await user.save();
  await AdminAuditLog.create({
    adminId: user._id,
    action: 'admin.password.change',
    targetType: 'user',
    targetId: user._id,
    changes: { passwordChanged: true },
  });
}
