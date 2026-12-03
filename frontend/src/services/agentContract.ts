import { agentCopy } from '../content/agentCopy.ts';
import { record } from './ledgerContract.ts';

export type AgentScope = 'read' | 'draft';
type Connector = { connector_command: string; connector_args_prefix: string[] };
export type AgentInfo = {
  available: boolean;
  ledger_name: string;
  ledger_id: string;
  host_kind: string;
  reason: string | null;
  skill_path?: string;
  guide_path?: string;
};
export type AgentConnection = Connector & {
  id: string;
  name: string;
  scope: AgentScope;
  profile_path: string;
  ledger_name: string;
  ledger_id: string;
  last_used_at: string | null;
};
const malformed = () => new Error(agentCopy.incompatible);
export function agentInfo(v: unknown): AgentInfo {
  if (
    !record(v) ||
    typeof v.available !== 'boolean' ||
    !(v.reason == null || typeof v.reason === 'string')
  )
    throw malformed();
  if (
    v.available &&
    (typeof v.ledger_name !== 'string' ||
      !v.ledger_name ||
      typeof v.ledger_id !== 'string' ||
      !v.ledger_id)
  )
    throw malformed();
  return {
    available: v.available,
    ledger_name: String(v.ledger_name ?? ''),
    ledger_id: String(v.ledger_id ?? ''),
    host_kind: String(v.host_kind ?? ''),
    reason: v.reason ?? null,
    skill_path: typeof v.skill_path === 'string' ? v.skill_path : undefined,
    guide_path: typeof v.guide_path === 'string' ? v.guide_path : undefined,
  };
}
export function agentConnection(v: unknown): AgentConnection {
  if (
    !record(v) ||
    typeof v.id !== 'string' ||
    !v.id ||
    typeof v.name !== 'string' ||
    !v.name ||
    !(v.scope === 'read' || v.scope === 'draft') ||
    typeof v.profile_path !== 'string' ||
    !v.profile_path ||
    typeof v.connector_command !== 'string' ||
    !v.connector_command ||
    !Array.isArray(v.connector_args_prefix) ||
    !v.connector_args_prefix.every((s: unknown) => typeof s === 'string') ||
    typeof v.ledger_name !== 'string' ||
    typeof v.ledger_id !== 'string' ||
    !(
      v.last_used_at === null ||
      (typeof v.last_used_at === 'string' &&
        Number.isFinite(Date.parse(v.last_used_at)))
    )
  )
    throw malformed();
  return {
    id: v.id,
    name: v.name,
    scope: v.scope,
    profile_path: v.profile_path,
    ledger_name: v.ledger_name,
    ledger_id: v.ledger_id,
    last_used_at: v.last_used_at,
    connector_command: v.connector_command,
    connector_args_prefix: v.connector_args_prefix,
  };
}
export type ConfigFormat = 'json' | 'toml' | 'cli';
export function connectorConfig(
  row: AgentConnection,
  format: ConfigFormat,
): string {
  const command = row.connector_command,
    args = [...row.connector_args_prefix, '--profile', row.profile_path];
  if (format === 'cli') {
    const win = /^(?:[A-Za-z]:[\\/]|\\\\)/.test(command);
    const quote = (s: string) =>
      "'" + s.replace(/'/g, win ? "''" : "'\\''") + "'";
    return (
      (win ? '& ' : '') + [command, ...args, 'status'].map(quote).join(' ')
    );
  }
  args.push('mcp');
  if (format === 'toml')
    return (
      '[mcp_servers.homefolio]\ncommand = ' +
      JSON.stringify(command) +
      '\nargs = ' +
      JSON.stringify(args)
    );
  return JSON.stringify(
    { mcpServers: { homefolio: { command, args } } },
    null,
    2,
  );
}
