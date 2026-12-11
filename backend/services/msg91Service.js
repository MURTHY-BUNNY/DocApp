import axios from 'axios';
import HttpError from '../utils/HttpError.js';
import normalizeMobileNumber from '../utils/normalizeMobileNumber.js';

const VERIFY_ACCESS_TOKEN_URL = 'https://api.msg91.com/api/v5/widget/verifyAccessToken';
const MOBILE_PATTERN = /^\d{7,15}$/;

function getMsg91AuthKey() {
  const authKey = process.env.MSG91_AUTH_KEY?.trim();
  if (!authKey || authKey === 'your_msg91_auth_key') {
    throw new HttpError(
      503,
      'Patient OTP verification is temporarily unavailable.',
      undefined,
      'PATIENT_OTP_NOT_CONFIGURED',
    );
  }
  return authKey;
}

export function normalizeVerifiedPatientMobile(value) {
  if (typeof value !== 'string') return null;
  const mobile = normalizeMobileNumber(value).replace(/^\+/, '');
  return MOBILE_PATTERN.test(mobile) ? mobile : null;
}

export async function verifyMsg91AccessToken(accessToken) {
  const authKey = getMsg91AuthKey();
  let response;

  try {
    response = await axios.post(
      VERIFY_ACCESS_TOKEN_URL,
      { 'access-token': accessToken },
      {
        headers: {
          authkey: authKey,
          'content-type': 'application/json',
        },
        timeout: 8000,
        maxRedirects: 0,
        validateStatus: () => true,
      },
    );
  } catch {
    throw new HttpError(
      502,
      'The OTP provider could not be reached. Please try again.',
      undefined,
      'OTP_PROVIDER_UNAVAILABLE',
    );
  }

  const result = response.data;
  const providerCode = Number(result?.code);
  if (response.status === 200 && result?.type === 'success') {
    const mobile = normalizeVerifiedPatientMobile(result.message);
    if (mobile) return mobile;
  }

  if (providerCode === 701) {
    throw new HttpError(401, 'The MSG91 verification token is invalid or expired.', undefined, 'OTP_TOKEN_INVALID');
  }
  if (providerCode === 702) {
    throw new HttpError(409, 'This MSG91 verification token has already been used.', undefined, 'OTP_TOKEN_REPLAYED');
  }
  if (response.status === 401 || response.status === 403) {
    throw new HttpError(
      503,
      'Patient OTP verification is temporarily unavailable.',
      undefined,
      'OTP_PROVIDER_CONFIGURATION',
    );
  }

  throw new HttpError(
    response.status >= 500 ? 502 : 401,
    response.status >= 500
      ? 'The OTP provider could not verify the patient. Please try again.'
      : 'The MSG91 verification token is invalid or expired.',
    undefined,
    response.status >= 500 ? 'OTP_PROVIDER_UNAVAILABLE' : 'OTP_TOKEN_INVALID',
  );
}
