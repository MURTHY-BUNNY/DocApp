import HttpError from '../utils/HttpError.js';
import { AUTH_COOKIE_NAME, USER_ROLES, verifyAccessToken } from '../utils/jwt.js';

const USER_ID_PATTERN = /^[a-f\d]{24}$/i;

export default function authenticateToken(req, res, next) {
  const authorization = req.get('authorization');
  let token = req.cookies?.[AUTH_COOKIE_NAME];

  if (authorization) {
    const bearerMatch = authorization.match(/^Bearer\s+(\S+)$/i);
    if (!bearerMatch) {
      next(new HttpError(401, 'Authentication token is invalid.', undefined, 'TOKEN_INVALID'));
      return;
    }
    token = bearerMatch[1];
  }

  if (!token) {
    next(new HttpError(401, 'Authentication token is required.', undefined, 'TOKEN_MISSING'));
    return;
  }

  try {
    const claims = verifyAccessToken(token);
    if (
      typeof claims !== 'object'
      || typeof claims.sub !== 'string'
      || !USER_ID_PATTERN.test(claims.sub)
      || !USER_ROLES.includes(claims.role)
      || (claims.version !== undefined && (!Number.isSafeInteger(claims.version) || claims.version < 0))
    ) {
      next(new HttpError(401, 'Authentication token is invalid.', undefined, 'TOKEN_INVALID'));
      return;
    }

    req.user = { id: claims.sub, role: claims.role, authVersion: claims.version ?? 0 };
    next();
  } catch (error) {
    if (error?.name === 'TokenExpiredError') {
      next(new HttpError(401, 'Authentication token has expired.', undefined, 'TOKEN_EXPIRED'));
      return;
    }
    if (error?.name === 'JsonWebTokenError' || error?.name === 'NotBeforeError') {
      next(new HttpError(401, 'Authentication token is invalid.', undefined, 'TOKEN_INVALID'));
      return;
    }
    next(error);
  }
}
