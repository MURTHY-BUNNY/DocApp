import jwt from 'jsonwebtoken';

export const AUTH_COOKIE_NAME = 'doccare_token';
export const USER_ROLES = ['admin', 'doctor', 'patient', 'receptionist'];
const JWT_ISSUER = 'doccare-api';
const JWT_EXPIRY_PATTERN = /^[1-9]\d*(?:s|m|h|d|w|y)$/i;

export function getJwtConfiguration() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret === 'replace_with_a_long_random_secret' || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must be a random value of at least 32 bytes configured in backend/.env.');
  }

  const expiresIn = process.env.JWT_EXPIRES_IN?.trim();
  if (!expiresIn || !JWT_EXPIRY_PATTERN.test(expiresIn)) {
    throw new Error('JWT_EXPIRES_IN must be set in backend/.env using a duration such as 15m, 1h, or 1d.');
  }

  return { secret, expiresIn };
}

export function signAccessToken(user) {
  const { secret, expiresIn } = getJwtConfiguration();
  return jwt.sign(
    { role: user.role, version: user.authVersion ?? 0 },
    secret,
    {
      subject: user.id,
      issuer: JWT_ISSUER,
      expiresIn,
    },
  );
}

export function verifyAccessToken(token) {
  const { secret } = getJwtConfiguration();
  return jwt.verify(token, secret, { issuer: JWT_ISSUER });
}

export function getAccessTokenExpiry(token) {
  const claims = jwt.decode(token);
  return Number.isInteger(claims?.exp) ? claims.exp * 1000 : undefined;
}
