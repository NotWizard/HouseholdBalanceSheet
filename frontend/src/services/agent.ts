import { getApiBaseUrl, getDesktopBridge } from '../config/runtime';
import { agentConnection, agentInfo, agentVerifyResult, type AgentScope } from './agentContract';
import { deleteJSON, getJSON, postJSON, putJSON } from './apiClient';
import { fetchWithTimeout, responseData, safeParseJson } from './apiTransport';
import { rows } from './ledgerContract';

const route = '/agent/connections';
const connectionRoute = (id: string) => route + '/' + encodeURIComponent(id);
export const getAgentInfo = () =>
  getJSON<unknown>('/agent/info').then(agentInfo);
export const getAgentConnections = () =>
  getJSON<unknown>(route).then((v) => rows(v, agentConnection));
export const pairAgent = (name: string, scope: AgentScope) =>
  postJSON<unknown>(route, { name, scope }).then(agentConnection);
export const ensureDefaultAgentConnection = () =>
  postJSON<unknown>(route + '/default', {}).then(agentConnection);
export const revokeAgent = (id: string) => deleteJSON(connectionRoute(id));

export async function updateAgentConnectionScope(id: string, scope: AgentScope) {
  const path = connectionRoute(id);
  // The existing Electron preload transports PUT but has no PATCH channel.
  if (getDesktopBridge()) return putJSON<unknown>(path, { scope }).then(agentConnection);
  const response = await fetchWithTimeout(getApiBaseUrl() + path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scope }),
  }, {});
  return agentConnection(responseData(await safeParseJson(response), response.status));
}

export const verifyAgentConnection = (id: string) =>
  postJSON<unknown>(connectionRoute(id) + '/verify', {}).then(agentVerifyResult);
