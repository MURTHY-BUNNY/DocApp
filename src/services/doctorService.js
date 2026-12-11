import apiClient from './apiClient';

export async function listDoctors(filters, signal) {
  const response = await apiClient.get('/doctors', {
    params: filters,
    signal,
  });
  return response.data;
}

export async function getDoctorProfile(id, signal) {
  const response = await apiClient.get(`/doctors/${encodeURIComponent(id)}`, { signal });
  return response.data.doctor;
}

export async function getDoctorAvailability(id, date, signal) {
  const response = await apiClient.get(`/doctors/${encodeURIComponent(id)}/availability`, {
    params: { date },
    signal,
  });
  return response.data.availability;
}
