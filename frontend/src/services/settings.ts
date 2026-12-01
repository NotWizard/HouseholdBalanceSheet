import { getJSON, putJSON } from './apiClient';
import type { SettingsUpdatePayload } from '../types';
import { ledgerSettings } from './ledgerContract';

export function fetchSettings() {
  return getJSON<unknown>('/settings').then(ledgerSettings);
}

export function updateSettings(payload: SettingsUpdatePayload) {
  return putJSON<unknown>('/settings', payload).then(ledgerSettings);
}
