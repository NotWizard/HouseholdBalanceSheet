import { analysisCopy } from '../content/analytics.ts';
import type { CorrelationData, CurrencyBreakdownItem, CurrencyOverviewData, CurrencySummary, RebalanceData, SankeyData, TrendData, VolatilityItem } from './analytics';
import type { CashflowAnalytics } from './cashflows';
import { cashflowItem, record, decimal as decimalText } from './ledgerContract.ts';

const numbers = (values: unknown, length: number): values is number[] =>
  Array.isArray(values) && values.length === length && values.every(Number.isFinite);
export const civilDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

export function trendData(value: unknown): TrendData {
  if (!record(value) || !Array.isArray(value.dates) || !value.dates.every(civilDay)
      || !numbers(value.total_asset,value.dates.length) || !numbers(value.total_liability,value.dates.length)
      || !numbers(value.net_asset,value.dates.length)) throw new Error(analysisCopy.trendInvalid);
  return {dates:value.dates,total_asset:value.total_asset,total_liability:value.total_liability,net_asset:value.net_asset};
}

export function correlationData(value: unknown): CorrelationData {
  if (!record(value) || !Array.isArray(value.assets) || !value.assets.every(asset => typeof asset === 'string')
      || !Array.isArray(value.matrix) || value.matrix.length !== value.assets.length) throw new Error(analysisCopy.matrixInvalid);
  const size = value.assets.length;
  if (!value.matrix.every(row => Array.isArray(row) && row.length === size && row.every(v =>
    v === null || (Number.isFinite(v) && Math.abs(v) <= 1 + 8 * Number.EPSILON)))) throw new Error(analysisCopy.matrixValueInvalid);
  return {assets:value.assets, matrix:value.matrix};
}

export function volatilityData(value: unknown): VolatilityItem[] {
  if (!Array.isArray(value) || !value.every(item => record(item) && typeof item.asset === 'string'
    && (item.volatility === null || Number.isFinite(item.volatility)) && Number.isSafeInteger(item.sample_size)
    && typeof item.insufficient_data === 'boolean')) throw new Error(analysisCopy.volInvalid);
  return value;
}

const finiteFields = (row: Record<string, unknown>, fields: string[]) => fields.every(field => Number.isFinite(row[field]));
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const textOrNull = (value: unknown) => value == null || typeof value === 'string';
const memberId = (value: unknown) => value === null || count(value);

export function sankeyData(value: unknown): SankeyData {
  if (!record(value) || !Array.isArray(value.nodes) || !Array.isArray(value.links) ||
    !value.nodes.every(n => record(n) && typeof n.id === 'string' && typeof n.name === 'string' && count(n.depth)
      && (n.node_type === 'member' || n.node_type === 'category' || n.node_type === 'holding')
      && (n.holding_type == null || n.holding_type === 'asset' || n.holding_type === 'liability')
      && Number.isFinite(n.amount) && textOrNull(n.member_name) && textOrNull(n.category_path)
      && (n.share_pct == null || Number.isFinite(n.share_pct)))) throw new Error(analysisCopy.flowInvalid);
  // Depth describes *visual placement*: liabilities branch left and assets
  // branch right, but both use member -> category -> holding edges.
  const stages = new Map(value.nodes.map(n => [n.id, ['member', 'category', 'holding'].indexOf(n.node_type)]));
  if (stages.size !== value.nodes.length || !value.links.every(link => record(link) &&
    stages.has(link.source) && stages.has(link.target) && stages.get(link.source)! < stages.get(link.target)!
    && typeof link.value === 'number' && Number.isFinite(link.value) && link.value >= 0))
    throw new Error(analysisCopy.edgeInvalid);
  return {nodes:value.nodes,links:value.links};
}

function summary(value: unknown): value is CurrencySummary {
  return record(value) && typeof value.currency === 'string' && /^[A-Z]{3,10}$/.test(value.currency)
    && count(value.asset_count) && count(value.liability_count)
    && finiteFields(value,['total_asset','total_liability','net_asset','total_asset_base','total_liability_base','net_asset_base']);
}

function holdingRow(value: unknown, currency: string, type?: string): value is CurrencyBreakdownItem {
  return record(value) && count(value.id) && typeof value.name === 'string' && typeof value.category_path === 'string'
    && value.currency === currency && (value.type === 'asset' || value.type === 'liability') && (!type || value.type === type)
    && finiteFields(value,['amount_original','amount_base','share_pct']);
}

export function currencyOverviewData(value: unknown): CurrencyOverviewData {
  if (!record(value) || !Array.isArray(value.currencies) || !value.currencies.every(summary) || !record(value.details))
    throw new Error(analysisCopy.fxInvalid);
  const details: CurrencyOverviewData['details'] = {};
  for (const entry of value.currencies) {
    const detail = value.details[entry.currency];
    if (!record(detail) || !summary(detail.summary) || detail.summary.currency !== entry.currency
      || !Array.isArray(detail.items) || !detail.items.every(row => holdingRow(row, entry.currency))
      || !Array.isArray(detail.asset_breakdown) || !detail.asset_breakdown.every(row => holdingRow(row, entry.currency,'asset'))
      || !Array.isArray(detail.liability_breakdown) || !detail.liability_breakdown.every(row => holdingRow(row, entry.currency,'liability')))
      throw new Error(analysisCopy.fxDetailsInvalid);
    details[entry.currency] = {summary:entry,items:detail.items,asset_breakdown:detail.asset_breakdown,liability_breakdown:detail.liability_breakdown};
  }
  return { currencies:value.currencies, details };
}

export function rebalanceData(value: unknown): RebalanceData {
  if (!record(value) || typeof value.valid !== 'boolean' || !count(value.excluded_count)
    || !finiteFields(value,['participating_amount','excluded_amount'])
    || (value.reason !== 'ok' && value.reason !== 'no_participating_assets' && value.reason !== 'invalid_target_total' && value.reason !== 'zero_participating_amount')
    || !Array.isArray(value.allocations) || !value.allocations.every(a => record(a) && memberId(a.member_id)
      && typeof a.member_name === 'string' && typeof a.valid === 'boolean' && finiteFields(a,['participating_amount','target_ratio_total','target_ratio_gap']))
    || !Array.isArray(value.items) || !value.items.every(row => record(row) && count(row.id) && memberId(row.member_id)
      && typeof row.member_name === 'string' && typeof row.name === 'string' && (row.status === '低配' || row.status === '超配')
      && finiteFields(row,['target_ratio','current_ratio','deviation','current_amount','target_amount','adjustment_amount'])))
    throw new Error(analysisCopy.rebalanceInvalid);
  return {valid:value.valid,reason:value.reason,participating_amount:Number(value.participating_amount),excluded_amount:Number(value.excluded_amount),
    excluded_count:Number(value.excluded_count),allocations:value.allocations,items:value.items};
}

export function cashflowAnalyticsData(value: unknown): CashflowAnalytics {
  if (!record(value) || !civilDay(value.as_of) || typeof value.base_currency !== 'string' || !/^[A-Z]{3,10}$/.test(value.base_currency)
    || (value.grain !== 'month' && value.grain !== 'week') || !decimalText(value.income) || !decimalText(value.expense)
    || !decimalText(value.balance) || (value.surplus_rate !== null && !decimalText(value.surplus_rate))
    || !Array.isArray(value.items) || !Array.isArray(value.one_off) || !Array.isArray(value.unconverted) || !record(value.rates)
    || !Array.isArray(value.members) || !value.members.every(m => record(m) && count(m.member_id) && typeof m.name === 'string'
      && decimalText(m.income) && decimalText(m.expense) && decimalText(m.balance))
    || !Array.isArray(value.breakdown) || !value.breakdown.every(b => record(b) && (b.direction === 'income' || b.direction === 'expense')
      && typeof b.name === 'string' && decimalText(b.amount))) throw new Error(analysisCopy.cashflowInvalid);
  const rates: CashflowAnalytics['rates'] = {};
  for (const [currency,r] of Object.entries(value.rates)) {
    if (!/^[A-Z]{3,10}$/.test(currency) || !record(r) || !decimalText(r.rate) || Number(r.rate) <= 0
      || typeof r.estimated !== 'boolean' || !civilDay(r.date) || typeof r.provider !== 'string') throw new Error(analysisCopy.rateInvalid);
    rates[currency] = {rate:r.rate, estimated:r.estimated, date:r.date, provider:r.provider};
  }
  return {base_currency:value.base_currency, as_of:value.as_of, grain:value.grain, income:value.income, expense:value.expense, balance:value.balance,
    surplus_rate:value.surplus_rate, rates, breakdown:value.breakdown, members:value.members, one_off:value.one_off.map(cashflowItem),
    unconverted:value.unconverted.map(cashflowItem), items:value.items.map(row => {
      if (!record(row) || !decimalText(row.normalized_amount) || typeof row.category_name !== 'string' || typeof row.member_name !== 'string') throw new Error(analysisCopy.cashflowItemInvalid);
      return {...cashflowItem(row), normalized_amount:row.normalized_amount, category_name:row.category_name, member_name:row.member_name};
    })};
}
