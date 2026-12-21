import { api } from './api.js';

export const authService = {
  config: () => api.get('/auth/config').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  login: (credentials) => api.post('/auth/login', credentials).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
};
