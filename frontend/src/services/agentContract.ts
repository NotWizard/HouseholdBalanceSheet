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

function connectorArgs(row: AgentConnection, action: 'mcp' | 'status' = 'mcp') {
  return [...row.connector_args_prefix, '--profile', row.profile_path, action];
}

function shellInvocation(command: string, args: string[], standalone = false) {
  const win = /^(?:[A-Za-z]:[\\/]|\\\\)/.test(command);
  const quote = (s: string) => "'" + s.replace(/'/g, win ? "''" : "'\\''") + "'";
  return (win && standalone ? '& ' : '') + [command, ...args].map(quote).join(' ');
}

export function connectorConfig(
  row: AgentConnection,
  format: ConfigFormat,
): string {
  const command = row.connector_command;
  if (format === 'cli')
    return shellInvocation(command, connectorArgs(row, 'status'), true);
  const args = connectorArgs(row);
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

export function agentRegisterCommand(
  row: AgentConnection,
  host: 'codex' | 'claude',
): string {
  const prefix =
    host === 'codex'
      ? 'codex mcp add homefolio --'
      : 'claude mcp add --transport stdio --scope local homefolio --';
  return `${prefix} ${shellInvocation(row.connector_command, connectorArgs(row))}`;
}

export function agentSetupPrompt(
  row: AgentConnection,
  options?: { skillPath?: string; guidePath?: string },
): string {
  const expectedScope =
    row.scope === 'read'
      ? agentCopy.read
      : `${agentCopy.draft}（仅生成待确认草稿，不直接改账）`;
  const skillStep = options?.skillPath
    ? `如果当前宿主支持本机 Skill，请读取或安装官方 HomeFolio Skill 目录 ${JSON.stringify(options.skillPath)}，遵循其中的资产负债与现金流规则。Skill 不授予账本权限。` +
      (options.guidePath ? `可参考本机教程 ${JSON.stringify(options.guidePath)}。` : '')
    : '';
  const steps = [
    [
      '在当前宿主注册名为 homefolio 的本机 stdio MCP 服务。使用以下原样命令和参数，每个参数单独一项。',
      `   command: ${JSON.stringify(row.connector_command)}`,
      `   args: ${JSON.stringify(connectorArgs(row))}`,
      '   只写入本机用户配置或项目的本地配置，不要把个人路径提交到 Git。',
    ].join('\n'),
    ...(skillStep ? [skillStep] : []),
    `加载 MCP 服务后，立即调用 homefolio 的 status 工具。告诉我连到了哪个账本、它的基准币，以及返回的访问范围是否与「${expectedScope}」一致。如果需要重新开启宿主会话才能验证，请告诉我。`,
    '只通过 HomeFolio 工具访问账本。不要打开或读取连接文件，不要打印或上传其中的内容及凭据。不要直接访问 SQLite 文件。正式入账必须由我回到「家底儿」核对并确认。使用期间请保持家底儿或本地 Web 启动器运行。',
  ];
  return [
    `请帮我把本机的「家底儿（HomeFolio）」账本（${row.ledger_name}）接入当前 Agent，并验证连通性：`,
    ...steps.map((step, index) => `${index + 1}. ${step}`),
  ].join('\n\n');
}

export function agentStarterPrompts(
  scope: AgentScope,
): Array<{ id: string; title: string; summary: string; prompt: string }> {
  const prompts = [
    {
      id: 'overview',
      title: '查家庭资产与月度现金流总览',
      summary: '核对折算后的资产负债和本月预计收支',
      prompt: '请用 HomeFolio 工具帮我查一下当前账本的基准币、总资产、总负债、净资产，以及本月预计收入、支出和结余，区分估算口径与实际流水。',
    },
    {
      id: 'holdings',
      title: '按币种盘点核心持仓',
      summary: '按原币分组并查看折算金额最高的五项持仓',
      prompt: '请用 HomeFolio 工具按原币整理当前资产和负债分布，并列出折算后金额最高的前 5 项持仓。',
    },
  ];
  if (scope === 'draft')
    prompts.push({
      id: 'draft',
      title: '发截图或说明生成更新草稿',
      summary: '先核对已有条目，拿到批次号后回家底儿确认',
      prompt: '我接下来会发给你最新的持仓截图或账单说明。请先用 HomeFolio 的 catalog 和 holdings 核对我的成员、分类和已有条目，再生成一份资产更新草稿（不改目标占比），完成后把批次号发给我，我回「家底儿」核对并确认入账。',
    });
  return prompts;
}
