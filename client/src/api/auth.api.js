import api from './client';

export async function register(payload) {
  const res = await api.post('/auth/register', payload);
  return res.data.data;
}

export async function login(payload) {
  const res = await api.post('/auth/login', payload);
  return res.data.data;
}

export async function fetchMe() {
  const res = await api.get('/auth/me');
  return res.data.data.user;
}

export async function updateMe(payload) {
  const res = await api.patch('/auth/me', payload);
  return res.data.data.user;
}
