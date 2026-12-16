import axios from 'axios';

const STATUS_MESSAGES = {
  401: 'Your session has expired. Please sign in again.',
  403: 'You are not authorized to complete this request.',
  404: 'The requested service is not available.',
  500: 'The service encountered an error. Please try again later.',
};

export class ApiClientError extends Error {
  constructor(message, code, status) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

const apiClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000,
  headers: { Accept: 'application/json' },
});

apiClient.interceptors.response.use(
  response => response,
  error => {
    if (!error.response) {
      return Promise.reject(new ApiClientError(
        'Could not reach the DocCare service. Check your connection and try again.',
        'NETWORK_ERROR',
      ));
    }

    const { status, data } = error.response;
    const message = status !== 404 && typeof data?.message === 'string'
      ? data.message
      : STATUS_MESSAGES[status] || 'The service could not complete your request.';

    return Promise.reject(new ApiClientError(message, data?.code || 'REQUEST_FAILED', status));
  },
);

export default apiClient;
