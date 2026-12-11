import apiClient from './apiClient';

async function getCatalog(path) {
  const response = await apiClient.request({ url: `/catalog/${path}`, method: 'GET' });
  return response.data;
}

export async function getSpecializations() {
  const response = await getCatalog('specializations');
  if (response?.success !== true || !Array.isArray(response.items)) {
    throw new Error('Specializations could not be loaded.');
  }
  return response.items;
}

export async function getDepartments() {
  const response = await getCatalog('departments');
  if (response?.success !== true || !Array.isArray(response.items)) {
    throw new Error('Departments could not be loaded.');
  }
  return response.items;
}
