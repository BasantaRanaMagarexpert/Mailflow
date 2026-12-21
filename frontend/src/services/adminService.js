import { api } from './api.js';

export const adminService = {
  userOptions: () => api.get('/admin/users/options').then((r) => r.data),
  listUsers: (params) => api.get('/admin/users', { params }).then((r) => r.data),
  createUser: (payload) => api.post('/admin/users', payload).then((r) => r.data.user),
};
