import apiClient from './apiClient';

export async function getRoleDashboard(role, signal) {
  const endpoint = {
    patient: '/patients/dashboard',
    doctor: '/doctors/dashboard',
    receptionist: '/receptionists/dashboard',
  }[role];
  if (!endpoint) throw new Error('Unsupported dashboard role.');
  const response = await apiClient.get(endpoint, { signal });
  return response.data.dashboard;
}

export async function listAppointments(params = {}) {
  const response = await apiClient.get('/appointments', { params });
  return response.data;
}

export async function updateAppointmentStatus(id, status) {
  const response = await apiClient.patch(`/appointments/${id}/status`, { status });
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

export async function createMedicalRecord(payload) {
  const response = await apiClient.post('/medical-records', payload);
  return response.data;
}

export async function createPrescription(payload) {
  const response = await apiClient.post('/prescriptions', payload);
  return response.data;
}

export async function getAppointmentDetails(id) {
  const response = await apiClient.get(`/appointments/${id}`);
  return response.data;
}

export async function listNotifications(params = {}) {
  const response = await apiClient.get('/notifications', { params });
  return response.data;
}

export async function getUnreadNotificationCount() {
  const response = await apiClient.get('/notifications/unread-count');
  return response.data.count;
}

export async function markNotificationRead(id) {
  const response = await apiClient.patch(`/notifications/${id}/read`);
  return response.data;
}

export async function deleteNotification(id) {
  await apiClient.delete(`/notifications/${id}`);
}

export async function listPatients(params = {}) {
  const response = await apiClient.get('/patients', { params });
  return response.data;
}

export async function getPatientProfile(signal) {
  const response = await apiClient.get('/patients/me', { signal });
  return response.data.patient;
}

export async function getMyDoctorProfile(signal) {
  const response = await apiClient.get('/doctors/me', { signal });
  return response.data.doctor;
}

export async function getMyReceptionistProfile(signal) {
  const response = await apiClient.get('/receptionists/me', { signal });
  return response.data.receptionist;
}

export async function updateMyReceptionistProfile(payload) {
  const response = await apiClient.put('/receptionists/me', payload);
  return response.data.receptionist;
}

export async function updateMyDoctorProfile(payload) {
  const response = await apiClient.put('/doctors/me', payload);
  return response.data.doctor;
}

export async function uploadMyDoctorPhoto(file) {
  const formData = new FormData();
  formData.append('photo', file);
  const response = await apiClient.put('/doctors/me/photo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.doctor;
}

export async function removeMyDoctorPhoto() {
  const response = await apiClient.delete('/doctors/me/photo');
  return response.data.doctor;
}

export async function createDoctorProfile(payload) {
  const response = await apiClient.post('/doctors/profile', payload);
  return response.data.doctor;
}

export async function updatePatientProfile(payload) {
  const response = await apiClient.put('/patients/me', payload);
  return response.data.patient;
}
