import apiClient from './apiClient';

export async function listAppointments(params = {}) {
  const response = await apiClient.get('/appointments', { params });
  return response.data;
}

export async function createAppointment(payload) {
  const response = await apiClient.post('/appointments', payload);
  return response.data;
}

export async function cancelAppointment(id, reason) {
  const response = await apiClient.patch(`/appointments/${id}/cancel`, { reason });
  return response.data;
}

export async function rescheduleAppointment(id, payload) {
  const response = await apiClient.patch(`/appointments/${id}/reschedule`, payload);
  return response.data;
}

export async function listMedicalRecords(params = {}) {
  const response = await apiClient.get('/medical-records', { params });
  return response.data;
}

export async function listPrescriptions(params = {}) {
  const response = await apiClient.get('/prescriptions', { params });
  return response.data;
}

export async function listNotifications(params = {}) {
  const response = await apiClient.get('/notifications', { params });
  return response.data;
}

export async function markNotificationRead(id) {
  const response = await apiClient.patch(`/notifications/${id}/read`);
  return response.data;
}
