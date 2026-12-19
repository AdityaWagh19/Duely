import axios from 'axios';

export const TOKEN_KEY = 'duely.token';

const baseURL =
  import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api/v1' : 'http://localhost:5000/api/v1');

const api = axios.create({ baseURL, withCredentials: true });

function isAuthAttempt(url) {
  const value = String(url || '');
  return value.includes('/auth/login') || value.includes('/auth/register');
}

api.interceptors.request.use((config) => {
  let token = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch {
    token = null;
  }
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error && error.response && error.response.status;
    const config = (error && error.config) || {};
    const sentToken = Boolean(config.headers && config.headers.Authorization);
    if (status === 401 && sentToken && !isAuthAttempt(config.url)) {
      window.dispatchEvent(new Event('duely:unauthorized'));
    }
    return Promise.reject(error);
  },
);

export default api;
