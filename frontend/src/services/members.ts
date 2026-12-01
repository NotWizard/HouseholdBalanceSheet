import { deleteJSON, getJSON, postJSON, putJSON } from './apiClient';
import { memberList, memberRecord } from './ledgerContract';

export function fetchMembers() {
  return getJSON<unknown>('/members').then(memberList);
}

export function createMember(name: string) {
  return postJSON<unknown>('/members', { name }).then(memberRecord);
}

export function updateMember(id: number, name: string) {
  return putJSON<unknown>(`/members/${id}`, { name }).then(memberRecord);
}

export function deleteMember(id: number) {
  return deleteJSON<boolean>(`/members/${id}`);
}
