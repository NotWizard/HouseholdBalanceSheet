import { dataErrors } from '../content/dataErrors.ts';
import type {ImportBatch, PreviewRow} from './ai';
import {decimal, id, record} from './ledgerContract.ts';

type BatchSummary = Omit<ImportBatch, 'records' | 'preview'>;
type CommitReceipt = {inserted: number; updated: number; skipped: number};
const total = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const optionalRecord = (v: unknown) => v === null || record(v);
const malformed = () => new Error(dataErrors.import);

export function batchSummary(v: unknown): BatchSummary {
  if (!record(v) || typeof v.id !== 'string' || !v.id || !id(v.revision) ||
    (v.domain !== 'assets' && v.domain !== 'cashflow') || typeof v.source !== 'string' ||
    typeof v.status !== 'string' || typeof v.filename !== 'string' || !optionalRecord(v.result) ||
    !(v.error === null || typeof v.error === 'string') || typeof v.created_at !== 'string' || typeof v.updated_at !== 'string') throw malformed();
  return {id:v.id,revision:v.revision,domain:v.domain,source:v.source,status:v.status,filename:v.filename,
    result:v.result as BatchSummary['result'],error:v.error,created_at:v.created_at,updated_at:v.updated_at};
}

/** A row becomes actionable only when both its identity and its preview are valid. */
function isPreviewRow(v: unknown, index: number, domain: BatchSummary['domain'], committed: boolean): v is PreviewRow {
  if (!record(v) || v.index !== index || typeof v.name !== 'string' || !record(v.evidence) ||
    !(v.error === null || typeof v.error === 'string') || !optionalRecord(v.before) || !optionalRecord(v.after) ||
    !Array.isArray(v.candidates) || !v.candidates.every((c:unknown) => record(c) && id(c.id) &&
    typeof c.name === 'string' && typeof c.currency === 'string' && decimal(c.amount_original)) ||
    !(v.difference == null || decimal(v.difference)) || !(v.coverage_token === undefined || typeof v.coverage_token === 'string')) return false;
  if (v.rollover !== undefined && !(domain === 'cashflow' && record(v.rollover) &&
    typeof v.rollover.effective_from === 'string' && typeof v.rollover.old_effective_to === 'string')) return false;
  if (v.cashflow_impact !== undefined) {
    const imp = v.cashflow_impact, period = (s:unknown) => record(s) &&
      (s.before === null || decimal(s.before)) && (s.after === null || decimal(s.after));
    if (!(domain === 'cashflow' && record(imp) && imp.basis === 'original_currency_per_active_period' &&
      (imp.before_currency === null || typeof imp.before_currency === 'string') && typeof imp.after_currency === 'string' &&
      period(imp.month) && period(imp.week))) return false;
  }
  if (v.action === 'error' || v.action === 'needs_confirmation') return true;
  const after = v.after;
  // A committed insert gains its new primary key; unselected inserts still have none.
  return ((v.action === 'insert' && (v.entity_id == null || (committed && id(v.entity_id))) && v.before === null) ||
    ((v.action === 'update' || v.action === 'unchanged') && id(v.entity_id) && record(v.before))) &&
    v.error === null && record(after) && typeof after.name === 'string' && !!after.name.trim() &&
    id(after.member_id) && typeof after.currency === 'string' && decimal(after.amount_original) &&
    (domain === 'assets' ? ((after.type === 'asset' || after.type === 'liability') && id(after.category_l3_id)) :
      ((after.direction === 'income' || after.direction === 'expense') && id(after.category_id)));
}

export function importBatch(v: unknown, expectedId?: string): ImportBatch {
  const summary = batchSummary(v);
  if (!record(v) || (expectedId !== undefined && summary.id !== expectedId) ||
    !Array.isArray(v.records) || !v.records.every(record)) throw malformed();
  const preview = v.preview;
  if (preview === null && summary.status !== 'previewed' && summary.status !== 'committed') return {...summary,records:v.records,preview:null};
  if (!record(preview) || typeof preview.base_currency !== 'string' || typeof preview.as_of !== 'string' ||
    !Array.isArray(preview.rows) || preview.rows.length !== v.records.length ||
    !preview.rows.every((row:unknown,i:number) => isPreviewRow(row,i,summary.domain,summary.status === 'committed'))) throw malformed();
  if (preview.unmatched !== undefined && !(Array.isArray(preview.unmatched) && preview.unmatched.every(x => typeof x === 'string'))) throw malformed();
  return {...summary, records:v.records, preview:{base_currency:preview.base_currency,as_of:preview.as_of,rows:preview.rows,
    ...(preview.unmatched ? {unmatched:preview.unmatched} : {})}};
}

export function commitReceipt(v: unknown, batchId: string): CommitReceipt {
  if (!record(v) || v.batch_id !== batchId || !total(v.inserted) || !total(v.updated) || !total(v.skipped)) throw malformed();
  return {inserted:v.inserted,updated:v.updated,skipped:v.skipped};
}
