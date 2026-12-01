import { getJSON } from './apiClient';
import { categoryTree } from './ledgerContract';

export function fetchCategories(type: 'asset' | 'liability') {
  return getJSON<unknown>(`/categories?type=${type}`).then((value) => categoryTree(value, type));
}
