import api from './client';

export async function getConnections() {
  const res = await api.get('/connections');
  return res.data.data.providers;
}

export async function getConnectorCatalog() {
  const res = await api.get('/connections/catalog');
  return res.data.data;
}

export async function getMailboxConnectUrl(provider) {
  const res = await api.get(`/connections/${provider}/connect`);
  return res.data.data.url;
}

export async function scanMailbox(provider, { serviceKey } = {}) {
  const payload = serviceKey ? { serviceKey } : {};
  const res = await api.post(`/connections/${provider}/scan`, payload);
  return res.data.data;
}

export async function disconnectMailbox(provider) {
  const res = await api.delete(`/connections/${provider}`);
  return res.data.data;
}

export async function scanReceiptText(text) {
  const res = await api.post('/discover/receipts', { text });
  return res.data.data;
}

export async function scanReceiptFile(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/discover/receipts', formData);
  return res.data.data;
}

export async function scanStatement(file, dateFormat = 'auto') {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('dateFormat', dateFormat);
  const res = await api.post('/discover/statement', formData);
  return res.data.data;
}
