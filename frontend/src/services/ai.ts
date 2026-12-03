import { getApiBaseUrl, getDesktopBridge } from '../config/runtime';
import { getJSON, postJSON, putJSON, deleteJSON, postForm } from './apiClient';
import { fetchWithTimeout } from './apiTransport';
import { triggerDownload } from './migration';
import { batchSummary, commitReceipt, importBatch } from './importContract';
import { rows } from './ledgerContract';

export type AIProvider = {
  id: string;
  name: string;
  provider: 'deepseek' | 'openai' | 'gemini' | 'anthropic' | 'custom';
  protocol: 'responses' | 'chat' | 'gemini' | 'anthropic';
  base_url: string;
  model: string;
  allow_local_http: boolean;
  is_default: boolean;
  text_verified: boolean;
  image_verified: boolean;
  secret_scope: string;
};
export type ProviderPayload = Omit<
  AIProvider,
  'id' | 'text_verified' | 'image_verified' | 'secret_scope'
>;
const sessionKeys = new Map<string, { key: string; scope: string }>();
export const fetchAIProviders = () => getJSON<AIProvider[]>('/ai/providers');
export const saveAIProvider = (data: ProviderPayload, id?: string) =>
  id
    ? putJSON<AIProvider>(`/ai/providers/${id}`, data)
    : postJSON<AIProvider>('/ai/providers', data);
export async function saveAIKey(provider: AIProvider, key: string) {
  const desktop = getDesktopBridge();
  if (desktop?.isDesktop) {
    if (!desktop.ai) throw new Error('桌面密钥桥不可用，请升级桌面应用');
    return desktop.ai.saveKey(provider.id, key);
  }
  sessionKeys.set(provider.id, { key, scope: provider.secret_scope });
  return { configured: true, storage: 'session' };
}
export async function aiKeyStatus(provider: AIProvider) {
  const desktop = getDesktopBridge();
  if (desktop?.isDesktop)
    return (
      desktop.ai?.keyStatus(provider.id) ?? {
        configured: false,
        storage: 'none',
      }
    );
  return {
    configured: sessionKeys.get(provider.id)?.scope === provider.secret_scope,
    storage: 'session',
  };
}
export async function authorizeAI(provider: AIProvider) {
  const desktop = getDesktopBridge();
  if (desktop?.isDesktop) {
    if (!desktop.ai) throw new Error('桌面密钥桥不可用');
    return desktop.ai.authorize(provider.id);
  }
  const saved = sessionKeys.get(provider.id);
  if (!saved) return; // self-hosted installations can use canonical provider environment keys
  if (saved.scope !== provider.secret_scope)
    throw new Error('服务地址/协议已变化，请重新填写密钥');
  return postJSON(`/ai/providers/${provider.id}/session-key`, {
    api_key: saved.key,
    secret_scope: saved.scope,
  });
}
export async function deleteAIProvider(provider: AIProvider) {
  await deleteJSON(`/ai/providers/${provider.id}`);
  sessionKeys.delete(provider.id);
  await getDesktopBridge()?.ai?.removeKey(provider.id);
}
export async function testAIProvider(provider: AIProvider, image: boolean) {
  await authorizeAI(provider);
  return postJSON<{
    provider: AIProvider;
    usage: Record<string, unknown>;
    verified: boolean;
  }>(`/ai/providers/${provider.id}/test`, { image }, { timeoutMs: 65_000 });
}
export async function discoverAIModels(provider: AIProvider) {
  await authorizeAI(provider);
  return postJSON<{ id: string; name: string; input_modalities: string[] }[]>(
    `/ai/providers/${provider.id}/models`,
    {},
    { timeoutMs: 25_000 },
  );
}
export async function recognizeAI(provider: AIProvider, form: FormData) {
  form.set('expected_scope', provider.secret_scope);
  form.set('expected_model', provider.model);
  await authorizeAI(provider);
  return postForm<unknown>('/ai/recognitions', form).then(value => importBatch(value));
}
export type PreviewRow = {
  index: number;
  name: string;
  action: 'insert' | 'update' | 'unchanged' | 'needs_confirmation' | 'error';
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  difference?: string | null;
  coverage_token?: string;
  rollover?: {effective_from:string;old_effective_to:string};
  cashflow_impact?: {basis:'original_currency_per_active_period'; before_currency:string|null; after_currency:string; month:{before:string|null;after:string|null};week:{before:string|null;after:string|null}};
  entity_id?: number | null;
  error: string | null;
  evidence: Record<string, unknown>;
  candidates: {
    id: number;
    name: string;
    currency: string;
    amount_original: string;
  }[];
};
export type ImportBatch = {
  id: string;
  domain: 'assets' | 'cashflow';
  source: string;
  status: string;
  revision: number;
  filename: string;
  records: Record<string, unknown>[];
  preview: { rows: PreviewRow[]; base_currency: string; as_of: string; unmatched?: string[] } | null;
  result: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};
export const fetchImportBatches = () =>
  getJSON<unknown>('/imports/batches').then(value => rows(value, batchSummary));
export const fetchPendingAgentDrafts = () =>
  getJSON<unknown>('/imports/batches?source=agent&pending=true').then(value => rows(value, batchSummary))
    .then(result => result.filter(row => row.source === 'agent' && ['draft','previewed'].includes(row.status)));
export const fetchImportBatch = (id: string) =>
  getJSON<unknown>(`/imports/batches/${id}`).then(value => importBatch(value, id));
export const previewBatch = (id: string) =>
  postJSON<unknown>(`/imports/batches/${id}/preview`, {}).then(value => importBatch(value, id));
export const reviseBatch = (
  batch: ImportBatch,
  records: Record<string, unknown>[],
) =>
  putJSON<unknown>(`/imports/batches/${batch.id}/records`, {
    revision: batch.revision,
    records,
  }).then(value => importBatch(value, batch.id));
export const commitBatch = (
  batch: ImportBatch,
  indexes: number[],
  idempotency_key: string,
) =>
  postJSON<unknown>(`/imports/batches/${batch.id}/commit`, {
    revision: batch.revision,
    indexes,
    idempotency_key,
  }).then(value => commitReceipt(value, batch.id));
export const cancelRecognition = (id: string) =>
  postJSON(`/ai/recognitions/${id}/cancel`, {});
export const importCSVBatch = (file: File, domain: string) => {
  const form = new FormData();
  form.append('file', file);
  form.append('domain', domain);
  return postForm<unknown>('/imports/batches/csv', form).then(value => importBatch(value));
};
export const clearSourceImages = (id: string) =>
  deleteJSON(`/ai/recognitions/${id}/images`);
export const fetchImportChanges = (id: string) =>
  getJSON<
    {
      entity_id: number;
      before: Record<string, unknown> | null;
      after: Record<string, unknown>;
      evidence: Record<string, unknown>;
    }[]
  >(`/imports/batches/${id}/changes`);
export async function downloadSelectedCSV(
  batch: ImportBatch,
  indexes: number[],
) {
  const result = await postJSON<{ filename: string; content: string }>(
    `/imports/batches/${batch.id}/csv-selection`,
    { indexes },
  );
  triggerDownload(result.content, result.filename, 'text/csv;charset=utf-8');
}
export async function retainedImageURL(batchId: string, fileId: string) {
  const path = `/ai/recognitions/${encodeURIComponent(batchId)}/images/${encodeURIComponent(fileId)}`;
  const desktop = getDesktopBridge();
  if (desktop?.isDesktop) {
    const response = await desktop.api.binary.get(path);
    if (!response.ok) throw new Error('原图未保留或已清除');
    return URL.createObjectURL(
      new Blob([response.body], {
        type: response.headers['content-type'] ?? 'image/png',
      }),
    );
  }
  const response = await fetchWithTimeout(`${getApiBaseUrl()}${path}`, {}, {});
  if (!response.ok) throw new Error('原图未保留或已清除');
  return URL.createObjectURL(await response.blob());
}
