import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true });

// ---- CSRF: fetch a token once, send it on every state-changing request ----
let csrfToken = null;
let pendingToken = null;

function loadCsrfToken({ force = false } = {}) {
  if (csrfToken && !force) return Promise.resolve(csrfToken);
  pendingToken ??= axios
    .get('/api/auth/csrf', { withCredentials: true })
    .then((response) => {
      csrfToken = response.data.csrfToken;
      return csrfToken;
    })
    .finally(() => {
      pendingToken = null;
    });
  return pendingToken;
}

const STATE_CHANGING = new Set(['post', 'put', 'patch', 'delete']);

api.interceptors.request.use(async (config) => {
  if (STATE_CHANGING.has((config.method ?? 'get').toLowerCase())) {
    config.headers['X-CSRF-Token'] = await loadCsrfToken();
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error;
    const code = response?.data?.error?.code;

    // Token missing or rotated (for example after a server restart): fetch a new one and retry once.
    if (code === 'CSRF_INVALID' && config && !config._csrfRetried) {
      config._csrfRetried = true;
      config.headers['X-CSRF-Token'] = await loadCsrfToken({ force: true });
      return api(config);
    }

    if (response?.status === 401 && !config?.url?.endsWith('/auth/login') && !config?.url?.endsWith('/auth/me')) {
      window.dispatchEvent(new Event('mailflow:session-expired'));
    }
    return Promise.reject(error);
  },
);

/** Normalizes any failed request into { message, code, fieldErrors }. */
export function getErrorInfo(error) {
  const apiError = error?.response?.data?.error;
  if (apiError) {
    return { message: apiError.message, code: apiError.code, fieldErrors: apiError.details ?? {} };
  }
  if (error?.request) {
    return {
      message: 'Cannot reach the MailFlow server. Check that the backend is running.',
      code: 'NETWORK_ERROR',
      fieldErrors: {},
    };
  }
  return { message: 'Something unexpected happened. Please try again.', code: 'UNKNOWN', fieldErrors: {} };
}
