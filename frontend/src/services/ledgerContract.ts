import { dataErrors } from '../content/dataErrors.ts';
import type { CategoryNode, Holding, Member, Settings } from '../types';
import type { CashflowItem, CashflowCategory } from './cashflows';

export const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const id = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const currency = (value: unknown) => typeof value === 'string' && /^[A-Z]{3,10}$/.test(value);
const dateOrNull = (value: unknown) => value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
export const decimal = (value: unknown): value is string => typeof value === 'string' && /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value) && Number.isFinite(Number(value));

export function rows<T>(value: unknown, decode: (raw: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error(dataErrors.list);
  return value.map(decode);
}

export function holdingRecord(value: unknown): Holding {
  const valid = (v: unknown): v is Holding => record(v) && id(v.id) && id(v.member_id) && id(v.family_id) &&
    id(v.category_l1_id) && id(v.category_l2_id) && id(v.category_l3_id) && currency(v.currency) &&
    (v.type === 'asset' || v.type === 'liability') && typeof v.name === 'string' &&
    finite(v.amount_original) && finite(v.amount_base) && (v.target_ratio === null || (finite(v.target_ratio) && v.target_ratio >= 0 && v.target_ratio <= 100)) &&
    typeof v.updated_at === 'string' && typeof v.source === 'string';
  if (!valid(value)) throw new Error(dataErrors.holding);
  return value;
}

export function cashflowItem(value: unknown): CashflowItem {
  const valid = (v: unknown): v is CashflowItem => record(v) && id(v.id) && id(v.member_id) && id(v.category_id) &&
    (v.direction === 'income' || v.direction === 'expense') && typeof v.name === 'string' &&
    currency(v.currency) && decimal(v.amount_original) && id(v.interval) && typeof v.frequency_unit === 'string' &&
    ['once','day','week','month','year'].includes(v.frequency_unit) && dateOrNull(v.effective_from) && dateOrNull(v.effective_to) &&
    dateOrNull(v.one_off_date) && (v.frequency_unit !== 'once' || v.one_off_date !== null) &&
    typeof v.status === 'string' && ['active','paused','ended'].includes(v.status) &&
    typeof v.note === 'string' && typeof v.source === 'string' && typeof v.updated_at === 'string';
  if (!valid(value)) throw new Error(dataErrors.cashflow);
  return value;
}

export function cashflowCategory(value: unknown): CashflowCategory {
  if (!record(value) || !id(value.id) || typeof value.name !== 'string' || typeof value.active !== 'boolean' ||
      (value.direction !== 'income' && value.direction !== 'expense')) throw new Error(dataErrors.cashflowCategory);
  return {id:value.id,name:value.name,active:value.active,direction:value.direction};
}

export function memberRecord(value: unknown): Member {
  if (!record(value) || !id(value.id) || !id(value.family_id) || typeof value.name !== 'string' ||
      typeof value.created_at !== 'string' || typeof value.updated_at !== 'string') {
    throw new Error(dataErrors.member);
  }
  return {id: value.id, family_id: value.family_id, name: value.name, created_at: value.created_at, updated_at: value.updated_at};
}

export function memberList(value: unknown): Member[] {
  if (!Array.isArray(value)) throw new Error(dataErrors.members);
  return value.map(memberRecord);
}

export function categoryTree(value: unknown, type: CategoryNode['type']): CategoryNode[] {
  const visit = (nodes: unknown, parent: number | null, level: number): CategoryNode[] => {
    if (!Array.isArray(nodes) || (nodes.length && level > 3)) throw new Error(dataErrors.categoryTree);
    return nodes.map((node: unknown) => {
      if (!record(node) || !id(node.id) || node.level !== level || node.parent_id !== parent ||
          node.type !== type || typeof node.name !== 'string') throw new Error(dataErrors.categoryLevel);
      return {id: node.id, type, level, parent_id: parent, name: node.name, children: visit(node.children, node.id, level + 1)};
    });
  };
  return visit(value, null, 1);
}

export function ledgerSettings(value: unknown): Settings {
  if (!record(value) || typeof value.base_currency !== 'string' || !currency(value.base_currency) ||
      typeof value.timezone !== 'string' || typeof value.fx_provider !== 'string' ||
      typeof value.rebalance_threshold_pct !== 'number' || !Number.isFinite(value.rebalance_threshold_pct)) {
    throw new Error(dataErrors.settings);
  }
  // Reject an unsupported zone here, not midway through rendering an import history.
  try { new Intl.DateTimeFormat('zh-CN', {timeZone: value.timezone}); }
  catch { throw new Error(dataErrors.timezone); }
  return {base_currency: value.base_currency, timezone: value.timezone, fx_provider: value.fx_provider, rebalance_threshold_pct: value.rebalance_threshold_pct};
}
