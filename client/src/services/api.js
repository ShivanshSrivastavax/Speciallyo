import axios from 'axios';

export const AUTH_TOKEN_KEY = 'speciallyo_session';
export const SESSION_EXPIRED_EVENT = 'speciallyo:session-expired';

const baseURL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');
const publicApi = axios.create({ baseURL, timeout: 12_000 });
const creatorApi = axios.create({ baseURL, timeout: 12_000 });

creatorApi.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(AUTH_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

creatorApi.interceptors.response.use(undefined, (error) => {
  const token = sessionStorage.getItem(AUTH_TOKEN_KEY);
  if (error.response?.status === 401 && token && error.config.headers.Authorization === `Bearer ${token}`) {
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  return Promise.reject(error);
});

export function apiError(error, fallback) {
  return error.response?.data?.error || fallback;
}

const data = async (request) => {
  const response = await request;
  if (!response.data || typeof response.data !== 'object') {
    throw new Error('Unexpected API response.');
  }
  return response.data;
};

const proposals = '/api/proposals';
const publicProposal = (slug) => `/api/public/proposals/${encodeURIComponent(slug)}`;
const letterAccess = (token) => token ? { Authorization: `Bearer ${token}` } : undefined;

export const api = {
  login: (email, password) => data(publicApi.post('/api/auth/login', { email, password })),
  register: (name, email, password) => data(publicApi.post('/api/auth/register', { name, email, password })),
  me: () => data(creatorApi.get('/api/auth/me')),
  requestReset: (email) => data(publicApi.post('/api/auth/request-reset', { email })),
  resetPassword: (token, password) => data(publicApi.post('/api/auth/reset-password', { token, password })),
  listProposals: () => data(creatorApi.get(proposals)),
  getProposal: (id) => data(creatorApi.get(`${proposals}/${id}`)),
  createProposal: (proposal) => data(creatorApi.post(proposals, proposal)),
  updateProposal: (id, proposal) => data(creatorApi.put(`${proposals}/${id}`, proposal)),
  setStatus: (id, status) => data(creatorApi.patch(`${proposals}/${id}/status`, { status })),
  deleteProposal: (id) => creatorApi.delete(`${proposals}/${id}`),
  getResponses: (id) => data(creatorApi.get(`${proposals}/${id}/responses`)),
  getOwnerMedia: (id, mediaId, signal) => creatorApi.get(`${proposals}/${id}/media/${mediaId}`, { signal, responseType: 'blob' }).then(({ data }) => data),
  getLetterMedia: (slug, mediaId, token, signal) => publicApi.get(`${publicProposal(slug)}/media/${mediaId}`, {
    signal, responseType: 'blob', headers: letterAccess(token),
  }).then(({ data }) => data),
  saveMedia: (id, media) => {
    const payload = new FormData();
    let fileIndex = 0;
    const manifest = media.map(({ id, kind, text, date, file }) => {
      if (!file) return { id, kind, text, date: date || null };
      payload.append('files', file);
      return { kind, text, date: date || null, fileIndex: fileIndex++ };
    });
    payload.append('manifest', JSON.stringify(manifest));
    return data(creatorApi.put(`${proposals}/${id}/media`, payload, { timeout: 90_000 }));
  },
  getPublicProposal: (slug, signal, token) => data(publicApi.get(publicProposal(slug), { signal, headers: letterAccess(token) })),
  unlockLetter: (slug, passcode) => data(publicApi.post(`${publicProposal(slug)}/unlock`, { passcode })),
  sendReply: (slug, answer, submissionKey, token) => data(publicApi.post(`${publicProposal(slug)}/respond`, { answer, submissionKey }, { headers: letterAccess(token) })),
  savePlan: (slug, plan, submissionKey, token) => data(publicApi.put(`${publicProposal(slug)}/plan`, { plan, submissionKey }, { headers: letterAccess(token) })),
  recordVisit: (slug, token) => publicApi.post(`${publicProposal(slug)}/visit`, {}, { headers: letterAccess(token) }),
};
