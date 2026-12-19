import api from './client';

export async function listNotifications() {
  const res = await api.get('/notifications');
  return { data: res.data.data, unreadCount: res.data.meta?.unreadCount ?? 0 };
}

export async function markNotificationRead(id) {
  const res = await api.patch(`/notifications/${id}/read`);
  return res.data.data;
}

export async function markAllNotificationsRead() {
  const res = await api.post('/notifications/read-all');
  return res.data.data;
}
