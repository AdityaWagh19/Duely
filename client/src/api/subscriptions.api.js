import api from './client';

export async function listSubscriptions(params = {}) {
  const res = await api.get('/subscriptions', { params });
  return { data: res.data.data, meta: res.data.meta };
}

export async function getSubscription(id) {
  const res = await api.get(`/subscriptions/${id}`);
  return res.data.data;
}

export async function createSubscription(payload) {
  const res = await api.post('/subscriptions', payload);
  return res.data.data;
}

export async function updateSubscription(id, payload) {
  const res = await api.patch(`/subscriptions/${id}`, payload);
  return res.data.data;
}

export async function deleteSubscription(id) {
  await api.delete(`/subscriptions/${id}`);
}
