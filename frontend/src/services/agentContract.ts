import { agentCopy } from '../content/agentCopy.ts';
import { record } from './ledgerContract.ts';

export type AgentScope = 'read' | 'draft';
export type AgentSkillSummary = { name: string; description: string; path: string };
type Connector = { connector_command: string; connector_args_prefix: string[] };
export type AgentInfo = {
  available: boolean;
  ledger_name: string;
  ledger_id: string;
  host_kind: string;
  reason: string | null;
  skill_path?: string;
  guide_path?: string;
  skills_root?: string;
  skills?: AgentSkillSummary[];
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
export type AgentVerifyResult = {
  ok: boolean;
  server_name: 'homefolio';
  tool_count: number;
  read_count: number;
  draft_count: number;
  scope: AgentScope;
  ledger_name: string;
  last_used_at: string | null;
  detail: string | null;
};
const malformed = () => new Error(agentCopy.incompatible);
const isScope = (v: unknown): v is AgentScope => v === 'read' || v === 'draft';
const isTimestampOrNull = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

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
    skills_root: typeof v.skills_root === 'string' && v.skills_root ? v.skills_root : undefined,
    skills: Array.isArray(v.skills) ? v.skills.flatMap((skill: unknown) => {
      if (!record(skill) || typeof skill.name !== 'string' || !skill.name.trim() ||
          typeof skill.description !== 'string' || typeof skill.path !== 'string' || !skill.path.trim())
        return [];
      return [{ name: skill.name, description: skill.description, path: skill.path }];
    }) : undefined,
  };
}
export function agentConnection(v: unknown): AgentConnection {
  if (
    !record(v) ||
    typeof v.id !== 'string' ||
    !v.id ||
    typeof v.name !== 'string' ||
    !v.name ||
    !isScope(v.scope) ||
    typeof v.profile_path !== 'string' ||
    !v.profile_path ||
    typeof v.connector_command !== 'string' ||
    !v.connector_command ||
    !Array.isArray(v.connector_args_prefix) ||
    !v.connector_args_prefix.every((s: unknown) => typeof s === 'string') ||
    typeof v.ledger_name !== 'string' ||
    typeof v.ledger_id !== 'string' ||
    !isTimestampOrNull(v.last_used_at)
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

export function agentVerifyResult(v: unknown): AgentVerifyResult {
  if (
    !record(v) || typeof v.ok !== 'boolean' || v.server_name !== 'homefolio' ||
    !isCount(v.tool_count) || !isCount(v.read_count) || !isCount(v.draft_count) ||
    v.read_count + v.draft_count !== v.tool_count || !isScope(v.scope) ||
    typeof v.ledger_name !== 'string' || !v.ledger_name || !isTimestampOrNull(v.last_used_at) ||
    (v.detail !== null && typeof v.detail !== 'string') ||
    (v.ok
      ? v.detail !== null || v.tool_count === 0 || v.draft_count !== (v.scope === 'draft' ? 1 : 0)
      : !v.detail?.trim() || v.tool_count !== 0)
  )
    throw malformed();
  return {
    ok: v.ok,
    server_name: v.server_name,
    tool_count: v.tool_count,
    read_count: v.read_count,
    draft_count: v.draft_count,
    scope: v.scope,
    ledger_name: v.ledger_name,
    last_used_at: v.last_used_at,
    detail: v.detail,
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

export type AgentHostTab = 'codex' | 'antigravity' | 'claude' | 'json';
type AgentSkillOptions = {
  skillPath?: string;
  skillsRoot?: string;
  skills?: AgentSkillSummary[];
  guidePath?: string;
};

export function agentHostSnippet(row: AgentConnection, host: AgentHostTab): {
  fileHint: string;
  content: string;
  cliCommand?: string;
} {
  const fileHint = agentCopy.hostFiles[host];
  if (host === 'codex') return {
    fileHint, content: connectorConfig(row, 'toml'), cliCommand: agentRegisterCommand(row, 'codex'),
  };
  if (host === 'claude') return {
    fileHint,
    content: JSON.stringify({
      mcpServers: { homefolio: { type: 'stdio', command: row.connector_command, args: connectorArgs(row) } },
    }, null, 2),
  };
  return { fileHint, content: connectorConfig(row, 'json') };
}

function installSkillsStep({ skillsRoot, skillPath, skills, guidePath }: AgentSkillOptions) {
  const example = skillPath || skills?.[0]?.path;
  const parent = example?.match(/^(.*[\\/])[^\\/]+[\\/]?$/)?.[1];
  const root = skillsRoot || parent;
  const scan = root
    ? '扫描本机官方 HomeFolio Skills 根目录 ' + JSON.stringify(root) + ' 下所有 */SKILL.md。'
    : example
      ? '从官方 Skill 目录 ' + JSON.stringify(example) + ' 找到上一级 skills 目录，再扫描其中所有 */SKILL.md。'
      : '仅在已知的本机 HomeFolio 安装目录内扫描 skills/*/SKILL.md；找不到时请向我索要官方 Skill 目录。';
  const names = skills?.length
    ? '家底儿当前发现的名称为 ' + skills.map(({ name }) => JSON.stringify(name)).join('、') + '，以实际扫描结果为准。'
    : '';
  return scan + names +
    '把找到的每个完整 Skill 文件夹安装或同步到当前宿主的本机用户 Skills 目录，不覆盖无关的 Skills。' +
    '请确认宿主实际识别了哪些 Skills，向我列出名称，并说明缺失项、权限限制或需要重启会话的步骤。' +
    (guidePath ? '可参考本机教程 ' + JSON.stringify(guidePath) + '。' : '');
}

export function agentSkillsInstallPrompt(options: AgentSkillOptions): string {
  return [
    '请在当前 Agent 中安装或同步全部官方 HomeFolio Skills，保留已有 MCP 配置。',
    installSkillsStep(options),
    'Skills 不包含凭据，也不授予账本访问权限。不要打开或读取连接文件和 SQLite，不要打印或上传凭据。正式入账仍须我回到「家底儿」人工确认。',
  ].join('\n\n');
}

export function agentSetupPrompt(
  row: AgentConnection,
  options?: AgentSkillOptions,
): string {
  const allSkills = Boolean(options?.skillsRoot || options?.skills);
  const expectedScope =
    row.scope === 'read'
      ? agentCopy.read
      : `${agentCopy.draft}（仅生成待确认草稿，不直接改账）`;
  const skillStep = allSkills && options
    ? installSkillsStep(options)
    : options?.skillPath
    ? `如果当前宿主支持本机 Skill，请读取或安装官方 HomeFolio Skill 目录 ${JSON.stringify(options.skillPath)}，遵循其中的资产负债与现金流规则。Skill 不授予账本权限。` +
      (options.guidePath ? `可参考本机教程 ${JSON.stringify(options.guidePath)}。` : '')
    : '';
  const steps = [
    [
      '在当前宿主注册名为 homefolio 的本机 stdio MCP 服务。使用以下原样命令和参数，每个参数单独一项。',
      `   command: ${JSON.stringify(row.connector_command)}`,
      `   args: ${JSON.stringify(connectorArgs(row))}`,
      '   只写入本机用户配置或项目的本地配置，不要把个人路径提交到 Git。',
      ...(allSkills ? ['   合并或更新 homefolio 这一项，保留其他 MCP 配置，不要改变现有账本权限。'] : []),
    ].join('\n'),
    ...(skillStep ? [skillStep] : []),
    `加载 MCP 服务后，立即调用 homefolio 的 status 工具。告诉我连到了哪个账本、它的基准币，以及返回的访问范围是否与「${expectedScope}」一致。${allSkills ? '同时汇报已安装的 Skills 名称。' : ''}如果需要重新开启宿主会话才能验证，请告诉我。`,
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

export const HOMEFOLIO_MCP_TOOLS = [
  { name: 'status', access: 'read', description: '确认连接的账本、基准币和访问范围。' },
  { name: 'catalog', access: 'read', description: '查询账本成员与资产、负债、收支分类。' },
  { name: 'summary', access: 'read', description: '查询总资产、总负债、净资产与原币汇总。' },
  { name: 'holdings', access: 'read', description: '按条件查询资产与负债明细。' },
  { name: 'cashflows', access: 'read', description: '查询按月或按周估算的计划收支。' },
  { name: 'draft_status', access: 'read', description: '读取此连接的草稿状态、预检或入账回执。' },
  { name: 'create_draft', access: 'draft', description: '提议变更并生成待确认草稿，不直接改账。' },
] as const satisfies ReadonlyArray<{ name: string; access: AgentScope; description: string }>;

export function agentWorkflowCards(scope: AgentScope) {
  const [overview, holdings, draft] = agentStarterPrompts('draft');
  return [
    { ...overview, title: '资产与现金流总览', needsDraft: false },
    { ...holdings, needsDraft: false },
    {
      ...draft, title: '截图/文案生成更新草稿', needsDraft: scope === 'read',
      prompt: '我会发给你持仓截图或账单说明。请先用 HomeFolio 的 catalog 核对成员和分类，用 holdings 或 cashflows 查已有条目。只根据我给的资料提议资产或收支草稿（不改目标占比），告诉我批次号、预检差异和疑点，我会回「家底儿」核对并确认入账。',
    },
    {
      id: 'receipt', title: '核对草稿与入账回执', needsDraft: false,
      summary: '区分待确认草稿和已入账的实际变更',
      prompt: '我会给你一个批次号。请用同一 HomeFolio 连接的 draft_status 核对草稿状态。还没入账就列出待确认的差异，已入账就读回执和相关条目，告诉我实际更新、新增和跳过了多少项。',
    },
  ];
}
