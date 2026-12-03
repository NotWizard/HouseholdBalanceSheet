import { agentConnection, agentInfo, type AgentScope } from './agentContract';
import { deleteJSON, getJSON, postJSON } from './apiClient';
import { rows } from './ledgerContract';

const route = '/agent/connections';
export const getAgentInfo = () =>
  getJSON<unknown>('/agent/info').then(agentInfo);
export const getAgentConnections = () =>
  getJSON<unknown>(route).then((v) => rows(v, agentConnection));
export const pairAgent = (name: string, scope: AgentScope) =>
  postJSON<unknown>(route, { name, scope }).then(agentConnection);
export const revokeAgent = (id: string) =>
  deleteJSON(route + '/' + encodeURIComponent(id));
