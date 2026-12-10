import apiClient from './apiClient.js';

export const fetchCurrentUserProfile = async () => {
  const { data } = await apiClient.get('/me');
  return data.data;
};

export const listArticlesApi = async (params = {}) => {
  const { data } = await apiClient.get('/articles', { params });
  return data.data;
};

export const getArticleByIdApi = async (articleId) => {
  const { data } = await apiClient.get(`/articles/${articleId}`);
  return data.data;
};

export const createArticleJsonApi = async (payload) => {
  const { data } = await apiClient.post('/articles', payload);
  return data.data;
};

export const createArticleTxtApi = async (formData) => {
  const { data } = await apiClient.post('/articles', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data.data;
};

export const analyzeArticleApi = async (articleId, replaceExisting = false) => {
  const { data } = await apiClient.post(`/articles/${articleId}/analyze`, {
    replace_existing: replaceExisting,
  });
  return data.data;
};

export const updateClaimApi = async (claimId, payload) => {
  const { data } = await apiClient.patch(`/claims/${claimId}`, payload);
  return data.data;
};

export const addClaimSourceApi = async (claimId, payload) => {
  const { data } = await apiClient.post(`/claims/${claimId}/sources`, payload);
  return data.data;
};

export const updateClaimSourceApi = async (claimId, sourceId, payload) => {
  const { data } = await apiClient.patch(`/claims/${claimId}/sources/${sourceId}`, payload);
  return data.data;
};

export const removeClaimSourceApi = async (claimId, sourceId) => {
  const { data } = await apiClient.delete(`/claims/${claimId}/sources/${sourceId}`);
  return data.data;
};

export const resolveDateInconsistencyApi = async (inconsistencyId, payload) => {
  const { data } = await apiClient.patch(
    `/date-inconsistencies/${inconsistencyId}/resolve`,
    payload
  );
  return data.data;
};

export const verifyClaimApi = async (claimId, payload) => {
  const { data } = await apiClient.patch(`/claims/${claimId}/verify`, payload);
  return data.data;
};

export const decideArticleApi = async (articleId, payload) => {
  const { data } = await apiClient.patch(`/articles/${articleId}/decision`, payload);
  return data.data;
};

export const fetchArticleReportApi = async (articleId) => {
  const { data } = await apiClient.get(`/articles/${articleId}/report`);
  return data.data;
};
