import { deleteJSON, getJSON, postJSON, putJSON } from './apiClient';
import { cashflowAnalyticsData } from './chartData';
import { cashflowCategory, cashflowItem, rows } from './ledgerContract';

export type CashflowPayload = {
  member_id: number;
  category_id: number;
  direction: 'income' | 'expense';
  name: string;
  currency: string;
  amount_original: string;
  frequency_unit: 'once' | 'day' | 'week' | 'month' | 'year';
  interval: number;
  effective_from: string | null;
  effective_to: string | null;
  one_off_date: string | null;
  status: 'active' | 'paused' | 'ended';
  note: string;
};
export type CashflowItem = CashflowPayload & {
  id: number;
  source: string;
  updated_at: string;
};
export type CashflowCategory = {
  id: number;
  name: string;
  direction: 'income' | 'expense';
  active: boolean;
};
export type CashflowAnalytics = {
  base_currency: string;
  grain: string;
  as_of: string;
  income: string;
  expense: string;
  balance: string;
  surplus_rate: string | null;
  rates: Record<
    string,
    { rate: string; estimated: boolean; date?: string; provider?: string }
  >;
  items: (CashflowItem & {
    normalized_amount: string;
    member_name: string;
    category_name: string;
  })[];
  one_off: CashflowItem[];
  unconverted: CashflowItem[];
  breakdown: { direction: string; name: string; amount: string }[];
  members: {
    member_id: number;
    name: string;
    income: string;
    expense: string;
    balance: string;
  }[];
};
export const fetchCashflows = () => getJSON<unknown>('/cashflows/items').then(value => rows(value, cashflowItem));
export const fetchCashflowCategories = () =>
  getJSON<unknown>('/cashflows/categories').then(value => rows(value, cashflowCategory));
export const saveCashflow = (payload: CashflowPayload, id?: number) =>
  (id
    ? putJSON<unknown>(`/cashflows/items/${id}`, payload)
    : postJSON<unknown>('/cashflows/items', payload)).then(cashflowItem);
export const endCashflow = (id: number) => deleteJSON(`/cashflows/items/${id}`);
export const saveCashflowCategory = (
  payload: Omit<CashflowCategory, 'id'>,
  id?: number,
) =>
  id
    ? putJSON(`/cashflows/categories/${id}`, payload)
    : postJSON('/cashflows/categories', payload);
export function fetchCashflowAnalytics(members: number[], grain: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ grain });
  members.forEach((id) => params.append('member_ids', String(id)));
  return getJSON<unknown>(`/cashflows/analytics?${params}`, {signal}).then(cashflowAnalyticsData);
}
export function cashflowPayload(item: CashflowItem): CashflowPayload {
  const { id: _id, source: _source, updated_at: _updatedAt, ...payload } = item;
  return payload;
}
export function frequencyLabel(unit: string, interval = 1) {
  if (unit === 'once') return '单次（不均摊）';
  return `每${interval === 1 ? '' : interval}${({ day: '天', week: '周', month: interval === 1 ? '月' : '个月', year: '年' } as Record<string, string>)[unit] ?? unit}`;
}
