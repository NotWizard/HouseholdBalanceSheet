import { analysisCopy } from '../content/analytics.ts';
import { getJSON } from './apiClient';
import { civilDay, correlationData, currencyOverviewData, rebalanceData, sankeyData, trendData, volatilityData } from './chartData';

export type AnalyticsDateRange = {
  startDate: string;
  endDate: string;
};

export type AnalyticsDateBounds = {
  start_date: string;
  end_date: string;
};

export type TrendData = {
  dates: string[];
  total_asset: number[];
  total_liability: number[];
  net_asset: number[];
};

export type VolatilityItem = {
  asset: string;
  volatility: number | null;
  sample_size: number;
  insufficient_data: boolean;
};

export type CorrelationData = {
  assets: string[];
  matrix: Array<Array<number | null>>;
};

export type SankeyData = {
  nodes: Array<{
    id: string;
    name: string;
    depth: number;
    node_type: 'member' | 'category' | 'holding';
    holding_type?: 'asset' | 'liability';
    amount?: number;
    member_id?: number;
    member_name?: string;
    category_path?: string;
    share_pct?: number | null;
  }>;
  links: Array<{ source: string; target: string; value: number }>;
};

export type RebalanceItem = {
  id: number;
  member_id: number | null;
  member_name: string;
  name: string;
  target_ratio: number;
  current_ratio: number;
  deviation: number;
  current_amount: number;
  target_amount: number;
  adjustment_amount: number;
  status: string;
};

export type RebalanceAllocation = {
  member_id: number | null;
  member_name: string;
  participating_amount: number;
  target_ratio_total: number;
  target_ratio_gap: number;
  valid: boolean;
};

export type RebalanceData = {
  valid: boolean;
  reason: 'ok' | 'no_participating_assets' | 'invalid_target_total' | 'zero_participating_amount';
  participating_amount: number;
  excluded_amount: number;
  excluded_count: number;
  allocations: RebalanceAllocation[];
  items: RebalanceItem[];
};

export type CurrencySummary = {
  currency: string;
  total_asset: number;
  total_liability: number;
  net_asset: number;
  total_asset_base: number;
  total_liability_base: number;
  net_asset_base: number;
  asset_count: number;
  liability_count: number;
};

export type CurrencyBreakdownItem = {
  id: number;
  name: string;
  type: 'asset' | 'liability';
  currency: string;
  category_path: string;
  amount_original: number;
  amount_base: number;
  share_pct: number;
};

export type CurrencyOverviewDetail = {
  summary: CurrencySummary;
  asset_breakdown: CurrencyBreakdownItem[];
  liability_breakdown: CurrencyBreakdownItem[];
  items: CurrencyBreakdownItem[];
};

export type CurrencyOverviewData = {
  currencies: CurrencySummary[];
  details: Record<string, CurrencyOverviewDetail>;
};

function buildAnalyticsQuery(filters: number | AnalyticsDateRange): string {
  const params = new URLSearchParams();

  if (typeof filters === 'number') {
    params.set('window', String(filters));
  } else {
    params.set('start_date', filters.startDate);
    params.set('end_date', filters.endDate);
  }

  return params.toString();
}

function buildDateRangeQuery(filters?: AnalyticsDateRange): string {
  if (!filters?.startDate || !filters?.endDate) {
    return '';
  }
  const params = new URLSearchParams();
  params.set('start_date', filters.startDate);
  params.set('end_date', filters.endDate);
  return params.toString();
}

export function fetchTrend(filters: number | AnalyticsDateRange = 90, signal?: AbortSignal) {
  return getJSON<unknown>(`/analytics/trend?${buildAnalyticsQuery(filters)}`, { signal }).then(trendData);
}

export async function fetchAnalyticsDateBounds() {
  const bounds = await getJSON<Partial<AnalyticsDateBounds> | null>('/analytics/date-bounds');
  if (!civilDay(bounds?.start_date) || !civilDay(bounds.end_date) || bounds.start_date > bounds.end_date)
    throw new Error(analysisCopy.dateInvalid);
  return {start_date: bounds.start_date, end_date: bounds.end_date};
}

export function fetchVolatility(filters: number | AnalyticsDateRange = 90, signal?: AbortSignal) {
  return getJSON<unknown>(`/analytics/volatility?${buildAnalyticsQuery(filters)}`, { signal }).then(volatilityData);
}

export function fetchCorrelation(filters: number | AnalyticsDateRange = 90, signal?: AbortSignal) {
  return getJSON<unknown>(`/analytics/correlation?${buildAnalyticsQuery(filters)}`, { signal }).then(correlationData);
}

export function fetchSankey(filters?: AnalyticsDateRange, signal?: AbortSignal) {
  const query = buildDateRangeQuery(filters);
  return getJSON<unknown>(query ? `/analytics/sankey?${query}` : '/analytics/sankey', { signal }).then(sankeyData);
}

export function fetchRebalance(filters?: AnalyticsDateRange, signal?: AbortSignal) {
  const query = buildDateRangeQuery(filters);
  return getJSON<unknown>(query ? `/analytics/rebalance?${query}` : '/analytics/rebalance', { signal }).then(rebalanceData);
}

export function fetchCurrencyOverview() {
  return getJSON<unknown>('/analytics/currency-overview').then(currencyOverviewData);
}
