import apiClient, { ApiClientError } from './apiClient';

let sessionRequest;
let adminSessionRequest;

export { ApiClientError as AuthApiError };

async function request(path, { method = 'POST', body, signal, headers } = {}) {
  const response = await apiClient.request({
    url: `/auth/${path}`,
    method,
    data: body,
    signal,
    headers,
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
export async function signIn(body, loginAttemptKey) {
  const response = await request('signin', {
    body,
    headers: loginAttemptKey ? { 'X-DocCare-Login-Attempt': loginAttemptKey } : undefined,
  });
  sessionRequest = undefined;
  return response;
}

export const authorizeLoginOtpSend = body => request('authorize-login-otp-send', { body });

export async function verifyOtp(body) {
  const response = await request('verify-otp', { body });
  sessionRequest = undefined;
  return response;
}

export const resendOtp = body => request('resend-otp', { body });
export async function verifyStaffLoginOtp(body) {
  const response = await request('verify-staff-otp', { body });
  sessionRequest = undefined;
  return response;
}
export const resendStaffLoginOtp = body => request('resend-staff-otp', { body });

export const verifyStaffSignupOtp = body => request('signup/verify-staff-otp', { body });
export const resendStaffSignupOtp = body => request('signup/resend-staff-otp', { body });

async function adminRequest(path, { method = 'POST', body, signal } = {}) {
  const response = await apiClient.request({
    url: `/admin/auth/${path}`,
    method,
    data: body,
    signal,
  });
  if (response.status === 204) return null;
  const payload = response.data;
  if (!payload || typeof payload !== 'object') {
    throw new AuthApiError('The Admin authentication service returned an invalid response.', 'INVALID_RESPONSE', response.status);
  }
  return payload;
}

export async function adminSignIn(body) {
  const response = await adminRequest('login', { body });
  adminSessionRequest = undefined;
  sessionRequest = undefined;
  return response;
}

export function getAdminSession() {
  if (!adminSessionRequest) {
    const pendingRequest = adminRequest('session', { method: 'GET' });
    const sharedRequest = pendingRequest.finally(() => {
      if (adminSessionRequest === sharedRequest) adminSessionRequest = undefined;
    });
    adminSessionRequest = sharedRequest;
  }
  return adminSessionRequest;
}

export async function adminSignOut() {
  try {
    return await adminRequest('logout');
  } finally {
    adminSessionRequest = undefined;
    sessionRequest = undefined;
  }
}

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
    adminSessionRequest = undefined;
  }
}

export function normalizeRole(role) {
  const normalized = String(role || '').toLowerCase();
  return ['admin', 'doctor', 'patient', 'receptionist'].includes(normalized) ? normalized : null;
}
