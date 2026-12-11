import apiClient, { ApiClientError } from './apiClient';

let sessionRequest;

export { ApiClientError as AuthApiError };

async function request(path, { method = 'POST', body, signal } = {}) {
  const response = await apiClient.request({
    url: `/auth/${path}`,
    method,
    data: body,
    signal,
  });

  if (response.status === 204) {
    if (path === 'signout') return null;
    throw new AuthApiError('The authentication service returned an invalid response.', 'INVALID_RESPONSE', response.status);
  }

  const payload = response.data;
  if (!payload || typeof payload !== 'object') {
    throw new AuthApiError('The authentication service returned an invalid response.', 'INVALID_RESPONSE', response.status);
  }

  return payload;
}

export const registerAccount = body => request('signup', { body });
export const verifySignupOtp = body => request('signup/verify-otp', { body });
export const resendSignupOtp = body => request('signup/resend-otp', { body });
export async function signIn(body) {
  const response = await request('signin', { body });
  sessionRequest = undefined;
  return response;
}

export async function verifyOtp(body) {
  const response = await request('verify-otp', { body });
  sessionRequest = undefined;
  return response;
}

export const resendOtp = body => request('resend-otp', { body });

export function getSession() {
  if (!sessionRequest) {
    const pendingRequest = request('session', { method: 'GET' });
    const sharedRequest = pendingRequest.finally(() => {
      if (sessionRequest === sharedRequest) sessionRequest = undefined;
    });
    sessionRequest = sharedRequest;
  }
  return sessionRequest;
}

export async function signOut() {
  try {
    return await request('signout');
  } finally {
    sessionRequest = undefined;
  }
}

export function normalizeRole(role) {
  const normalized = String(role || '').toLowerCase();
  return ['doctor', 'patient', 'receptionist'].includes(normalized) ? normalized : null;
}
