import { deleteJSON, getJSON, postJSON, putJSON } from './apiClient';
import { holdingRecord, rows } from './ledgerContract';

export type HoldingPayload = {
  member_id: number;
  type: 'asset' | 'liability';
  name: string;
  category_l1_id: number;
  category_l2_id: number;
  category_l3_id: number;
  currency: string;
  amount_original: string;
  target_ratio?: string | null;
};

export type HoldingBulkDeletePayload =
  | {
      mode: 'ids';
      holding_ids: number[];
    }
  | {
      mode: 'member';
      member_id: number;
    };

export type HoldingBulkDeleteResult = {
  deleted_count: number;
  deleted_ids: number[];
  member_id?: number | null;
  snapshot_refreshed: boolean;
};

export type HoldingTargetRatioItem = {
  id: number;
  target_ratio: string;
};

export type HoldingBulkUpdateTargetRatioPayload = {
  items: HoldingTargetRatioItem[];
};

export type HoldingBulkUpdateTargetRatioResult = {
  updated_count: number;
  updated_ids: number[];
  snapshot_refreshed: boolean;
};

export function fetchHoldings() {
  return getJSON<unknown>('/holdings').then((value) => rows(value, holdingRecord));
}

export function createHolding(payload: HoldingPayload) {
  return postJSON<unknown>('/holdings', payload).then(holdingRecord);
}

export function updateHolding(id: number, payload: HoldingPayload) {
  return putJSON<unknown>(`/holdings/${id}`, payload).then(holdingRecord);
}

export function deleteHolding(id: number) {
  return deleteJSON<boolean>(`/holdings/${id}`);
}

export function bulkDeleteHoldings(payload: HoldingBulkDeletePayload) {
  return postJSON<HoldingBulkDeleteResult>('/holdings/bulk-delete', payload);
}

export function bulkUpdateHoldingTargetRatio(payload: HoldingBulkUpdateTargetRatioPayload) {
  return postJSON<HoldingBulkUpdateTargetRatioResult>(
    '/holdings/bulk-update-target-ratio',
    payload
  );
}
