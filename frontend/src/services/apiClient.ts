import {
  getApiBaseUrl,
  getDesktopBridge,
  type DesktopFormDataEntry,
} from '../config/runtime';
import {
  responseData,
  fetchWithTimeout,
  safeParseJson,
  withRequestTimeout,
  type RequestExtras,
} from './apiTransport';

export { ApiError, ApiTimeoutError, fetchWithTimeout, safeParseJson, withRequestTimeout } from './apiTransport';
export type { RequestExtras } from './apiTransport';

async function requestDesktopJson<T>(
  url: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  body?: string
): Promise<T> {
  const desktopBridge = getDesktopBridge();
  if (!desktopBridge?.isDesktop) {
    throw new Error('当前不是桌面运行时');
  }

  let payload: unknown;
  if (method === 'GET') {
    payload = await desktopBridge.api.json.get(url);
  } else if (method === 'POST') {
    payload = await desktopBridge.api.json.post(url, body ?? '{}');
  } else if (method === 'PUT') {
    payload = await desktopBridge.api.json.put(url, body ?? '{}');
  } else {
    payload = await desktopBridge.api.json.delete(url);
  }

  return responseData<T>(payload);
}

async function request<T>(
  url: string,
  options?: RequestInit & RequestExtras
): Promise<T> {
  const desktopBridge = getDesktopBridge();
  if (desktopBridge?.isDesktop) {
    const method = (options?.method?.toUpperCase() ?? 'GET') as
      | 'GET'
      | 'POST'
      | 'PUT'
      | 'DELETE';
    // 桌面桥（IPC）Promise 没有内建超时/取消：包一层与 web fetch 路径一致的语义，
    // 主进程挂起时不再永不返回，React Query 卸载取消也能生效。
    return withRequestTimeout(
      requestDesktopJson<T>(
        url,
        method,
        typeof options?.body === 'string' ? options.body : undefined
      ),
      { timeoutMs: options?.timeoutMs, signal: options?.signal }
    );
  }

  const { timeoutMs, signal, ...fetchInit } = options ?? {};
  const response = await fetchWithTimeout(
    `${getApiBaseUrl()}${url}`,
    {
      ...fetchInit,
      headers: {
        'Content-Type': 'application/json',
        ...fetchInit?.headers,
      },
    },
    { timeoutMs, signal }
  );

  const json = await safeParseJson(response);
  return responseData<T>(json, response.status);
}

export async function getJSON<T>(
  url: string,
  extras?: RequestExtras
): Promise<T> {
  return request<T>(url, { method: 'GET', ...extras });
}

export async function postJSON<T>(
  url: string,
  body: unknown,
  extras?: RequestExtras
): Promise<T> {
  return request<T>(url, {
    method: 'POST',
    body: JSON.stringify(body),
    ...extras,
  });
}

export async function putJSON<T>(
  url: string,
  body: unknown,
  extras?: RequestExtras
): Promise<T> {
  return request<T>(url, {
    method: 'PUT',
    body: JSON.stringify(body),
    ...extras,
  });
}

export async function deleteJSON<T>(
  url: string,
  extras?: RequestExtras
): Promise<T> {
  return request<T>(url, { method: 'DELETE', ...extras });
}

export async function postForm<T>(
  url: string,
  formData: FormData,
  extras?: RequestExtras
): Promise<T> {
  const desktopBridge = getDesktopBridge();
  if (desktopBridge?.isDesktop) {
    return withRequestTimeout(
      desktopBridge.api.form.post(url, serializeFormData(formData))
        .then((payload) => responseData<T>(payload)),
      { timeoutMs: extras?.timeoutMs, signal: extras?.signal }
    );
  }

  const response = await fetchWithTimeout(
    `${getApiBaseUrl()}${url}`,
    {
      method: 'POST',
      body: formData,
    },
    { timeoutMs: extras?.timeoutMs, signal: extras?.signal }
  );

  const json = await safeParseJson(response);
  return responseData<T>(json, response.status);
}

function serializeFormData(formData: FormData): DesktopFormDataEntry[] {
  const entries: DesktopFormDataEntry[] = [];
  for (const [key, value] of formData.entries()) {
    entries.push([key, value]);
  }
  return entries;
}
