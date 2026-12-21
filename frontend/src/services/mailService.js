import { api } from './api.js';

const data = (response) => response.data;

export const mailService = {
  summary: () => api.get('/mail/summary').then(data),
  list: (params) => api.get('/mail/messages', { params }).then(data),
  get: (id) => api.get(`/mail/messages/${id}`).then((r) => r.data.message),
  saveDraft: (payload) => api.post('/mail/messages/draft', payload).then((r) => r.data.message),
  send: (payload) => api.post('/mail/messages/send', payload).then(data),
  bulk: (ids, action, extra = {}) => api.post('/mail/messages/bulk', { ids, action, ...extra }).then(data),
  emptyTrash: () => api.post('/mail/trash/empty').then(data),

  createLabel: (payload) => api.post('/mail/labels', payload).then((r) => r.data.label),
  updateLabel: (id, payload) => api.patch(`/mail/labels/${id}`, payload).then((r) => r.data.label),
  deleteLabel: (id) => api.delete(`/mail/labels/${id}`).then(data),

  limits: () => api.get('/mail/attachments/limits').then(data),
  uploadAttachment(file, onProgress) {
    const form = new FormData();
    form.append('file', file);
    return api
      .post('/mail/attachments', form, {
        onUploadProgress: (event) => event.total && onProgress?.(Math.round((event.loaded / event.total) * 100)),
      })
      .then((r) => r.data.attachment);
  },
  removeAttachment: (id) => api.delete(`/mail/attachments/${id}`).then(data),
  copyAttachments: (attachmentIds) => api.post('/mail/attachments/copy', { attachmentIds }).then((r) => r.data.attachments),
  downloadUrl: (id) => `/api/mail/attachments/${id}/download`,

  notifications: () => api.get('/mail/notifications').then(data),
  markNotificationsSeen: () => api.post('/mail/notifications/seen').then(data),
};

export const accountService = {
  updateProfile: (displayName) => api.patch('/account/profile', { displayName }).then(data),
  updateSignature: (signature) => api.put('/account/signature', { signature }).then(data),
  changePassword: (currentPassword, newPassword) => api.post('/account/password', { currentPassword, newPassword }).then(data),
};
