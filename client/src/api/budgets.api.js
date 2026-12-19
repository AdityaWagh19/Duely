import api from './client';

export async function listBudgets() {
  const res = await api.get('/budgets');
  return res.data.data;
}

export async function upsertBudget(category, monthlyLimit) {
  const res = await api.put(`/budgets/${encodeURIComponent(category)}`, { monthlyLimit });
  return res.data.data;
}

export async function deleteBudget(category) {
  await api.delete(`/budgets/${encodeURIComponent(category)}`);
}
