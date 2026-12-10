import apiClient from './apiClient.js';

/**
 * Queries the Express backend health check endpoint.
 */
export const fetchBackendHealth = async () => {
  const response = await apiClient.get('/health');
  return response.data;
};
