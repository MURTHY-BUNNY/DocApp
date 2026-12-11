import apiClient from './apiClient';

async function request(path, { method = 'GET', body, params } = {}) {
  const response = await apiClient.request({
    url: `/admin${path}`,
    method,
    data: body,
    params,
  });
  return response.data;
}

export const getAdminDashboard = () => request('/dashboard');
export const getAdminProfile = () => request('/profile');
export const updateAdminProfile = fullName => request('/profile', { method: 'PUT', body: { fullName } });
export const changeAdminPassword = body => request('/password', { method: 'PUT', body });
export const getAdminAuditLogs = params => request('/audit-logs', { params });

export function getAdminCollection(collection, params) {
  return request(`/${collection}`, { params });
}

export function getAdminResource(collection, id) {
  return request(`/${collection}/${encodeURIComponent(id)}`);
}

export function createAdminResource(collection, body) {
  return request(`/${collection}`, { method: 'POST', body });
}

export function updateAdminResource(collection, id, body, method = 'PUT') {
  return request(`/${collection}/${encodeURIComponent(id)}`, { method, body });
}

export function runAdminAction(collection, id, action, body = {}) {
  if (action === 'specialization') {
    return request(`/doctors/${encodeURIComponent(id)}/specialization`, { method: 'PUT', body });
  }
  if (action === 'status') {
    return request(`/${collection}/${encodeURIComponent(id)}/status`, { method: 'PATCH', body });
  }
  if (action === 'cancel') {
    return request(`/appointments/${encodeURIComponent(id)}/cancel`, { method: 'PATCH', body });
  }
  return request(`/${collection}/${encodeURIComponent(id)}/${action}`, { method: 'POST', body });
}
