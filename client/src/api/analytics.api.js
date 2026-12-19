import api from './client';

export async function getSummary() {
  const res = await api.get('/analytics/summary');
  return res.data.data;
}

export async function getByCategory() {
  const res = await api.get('/analytics/by-category');
  return res.data.data;
}

export async function getUpcoming(days = 30) {
  const res = await api.get('/analytics/upcoming', { params: { days } });
  return res.data.data;
}
