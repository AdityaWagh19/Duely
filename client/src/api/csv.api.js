import api from './client';

export async function importCsv(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/import/csv', formData);
  return res.data.data;
}

export async function downloadCsv() {
  const res = await api.get('/export/csv', { responseType: 'blob' });
  const disposition = res.headers['content-disposition'] || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  return {
    blob: res.data,
    filename: match ? match[1] : 'duely-subscriptions.csv',
  };
}
