import assert from 'node:assert/strict';
import test from 'node:test';
import {
  agentConnection,
  agentHostSnippet,
  agentInfo,
  agentRegisterCommand,
  agentSetupPrompt,
  agentSkillsInstallPrompt,
  agentStarterPrompts,
  agentVerifyResult,
  agentWorkflowCards,
  connectorConfig,
  HOMEFOLIO_MCP_TOOLS,
} from '../src/services/agentContract.ts';
import { importBatch } from '../src/services/importContract.ts';

const fixture = {
  id: 'connection-1',
  name: '桌面宿主',
  scope: 'read',
  ledger_name: '样本账本',
  ledger_id: 'ledger-1',
  connector_command: '/Applications/家底儿 App/homefolio',
  connector_args_prefix: [],
  profile_path: "/Users/sample/O'Brien/sample grant.json",
  last_used_at: null,
};

test('接入配置只包含执行路径与参数，保留空格，不复制未知的令牌字段', () => {
  const connection = agentConnection({ ...fixture, token: 'DO_NOT_DISPLAY' });
  const args = ['--profile', fixture.profile_path, 'mcp'];
  assert.deepEqual(JSON.parse(connectorConfig(connection, 'json')), {
    mcpServers: { homefolio: { command: fixture.connector_command, args } },
  });
  assert.equal(
    connectorConfig(connection, 'toml'),
    '[mcp_servers.homefolio]\ncommand = ' +
      JSON.stringify(fixture.connector_command) +
      '\nargs = ' +
      JSON.stringify(args),
  );
  assert.ok(connectorConfig(connection, 'cli').includes("'\\''"));
  const win = agentConnection({
    ...fixture,
    connector_command: 'C:\\Program Files\\家底儿\\homefolio.exe',
  });
  assert.match(connectorConfig(win, 'cli'), /^& '/);
  assert.ok(connectorConfig(win, 'cli').includes("O''Brien"));
  for (const input of [
    { scope: 'write' },
    { connector_command: null },
    { last_used_at: 'not-a-date' },
  ])
    assert.throws(() => agentConnection({ ...fixture, ...input }));
  assert.throws(() => agentInfo({ available: true }));
});

test('注册 Codex / Claude 时按 POSIX 和 PowerShell 规则引用完整 MCP 参数', () => {
  const posix = agentConnection({
    ...fixture,
    connector_command: `/Applications/O'Brien "Lab"/homefolio`,
    connector_args_prefix: ['/tmp/HomeFolio Scripts/homefolio.py', `--label=it's "local"`],
  });
  const invocation = String.raw`'/Applications/O'\''Brien "Lab"/homefolio' '/tmp/HomeFolio Scripts/homefolio.py' '--label=it'\''s "local"' '--profile' '/Users/sample/O'\''Brien/sample grant.json' 'mcp'`;
  const windows = agentConnection({
    ...fixture,
    connector_command: String.raw`C:\Program Files\O'Brien\homefolio.exe`,
    connector_args_prefix: [String.raw`C:\Agent Scripts\homefolio.py`],
    profile_path: String.raw`C:\Users\O'Brien\sample grant.json`,
  });
  const powershell = String.raw`'C:\Program Files\O''Brien\homefolio.exe' 'C:\Agent Scripts\homefolio.py' '--profile' 'C:\Users\O''Brien\sample grant.json' 'mcp'`;
  for (const [row, command] of [[posix, invocation], [windows, powershell]] as const) {
    assert.equal(agentRegisterCommand(row, 'codex'), `codex mcp add homefolio -- ${command}`);
    assert.equal(agentRegisterCommand(row, 'claude'), `claude mcp add --transport stdio --scope local homefolio -- ${command}`);
  }
});

test('接入提示词包含原样配置、权限与可选指南，不带出未授权字段', () => {
  const connection = {
    ...agentConnection({ ...fixture, connector_args_prefix: ['/local script.py'] }),
    token: 'RAW_GRANT_TOKEN',
    secret: 'RAW_GRANT_SECRET',
    sqlite_path: '/private/actual-ledger.sqlite',
  };
  const read = agentSetupPrompt(connection);
  const skillPath = `/local skills/O'Brien "Lab"/homefolio`;
  const guidePath = '/local docs/quick start.md';
  const draft = agentSetupPrompt({ ...connection, scope: 'draft' }, { skillPath, guidePath });
  assert.ok(read.startsWith(`请帮我把本机的「家底儿（HomeFolio）」账本（${fixture.ledger_name}）接入当前 Agent，并验证连通性：`));
  assert.ok(read.includes('「只读」'));
  assert.doesNotMatch(read, /官方 HomeFolio Skill|读取并提议草稿/);
  assert.equal(agentSetupPrompt(connection, { skillPath: '', guidePath }), read);
  assert.ok(draft.includes('读取并提议草稿（仅生成待确认草稿，不直接改账）'));
  assert.ok(draft.includes(`官方 HomeFolio Skill 目录 ${JSON.stringify(skillPath)}`));
  assert.ok(draft.includes(JSON.stringify(guidePath)));
  for (const prompt of [read, draft]) {
    assert.ok(prompt.includes(`command: ${JSON.stringify(fixture.connector_command)}`));
    assert.ok(prompt.includes(`args: ${JSON.stringify(['/local script.py', '--profile', fixture.profile_path, 'mcp'])}`));
    assert.match(prompt, /本机用户配置.*不要把个人路径提交到 Git/);
    assert.match(prompt, /调用 homefolio 的 status 工具.*基准币.*访问范围/);
    assert.match(prompt, /不要打开或读取连接文件，不要打印或上传其中的内容及凭据/);
    assert.match(prompt, /不要直接访问 SQLite 文件/);
    assert.match(prompt, /回到「家底儿」核对并确认/);
    assert.match(prompt, /保持家底儿或本地 Web 启动器运行/);
    assert.doesNotMatch(prompt, /RAW_GRANT_TOKEN|RAW_GRANT_SECRET|actual-ledger\.sqlite/);
  }
  assert.doesNotMatch(agentRegisterCommand(connection, 'codex'), /RAW_GRANT_TOKEN|RAW_GRANT_SECRET|actual-ledger\.sqlite/);
});

test('只有草稿权限会提供带核对、批次号和人工确认的更新提问', () => {
  const read = agentStarterPrompts('read');
  const draft = agentStarterPrompts('draft');
  assert.deepEqual(read.map(({ id }) => id), ['overview', 'holdings']);
  assert.deepEqual(draft.map(({ id }) => id), ['overview', 'holdings', 'draft']);
  assert.deepEqual(draft.slice(0, 2), read);
  assert.match(read[0].prompt, /区分估算口径与实际流水/);
  assert.match(read[1].prompt, /原币.*折算后金额最高的前 5 项/);
  assert.match(draft[2].prompt, /catalog 和 holdings.*不改目标占比.*批次号.*核对并确认入账/);
});

const skillsRoot = '/Applications/家底儿 App/skills';
const skills = [
  { name: 'homefolio', description: '通过 HomeFolio 查账。', path: skillsRoot + '/homefolio' },
  { name: 'future-skill', description: '', path: skillsRoot + '/extra' },
];

test('接入信息解析官方 Skills 清单，兼容没有清单的旧版服务', () => {
  const legacy = { available: true, ledger_name: fixture.ledger_name, ledger_id: fixture.ledger_id };
  assert.equal(agentInfo(legacy).skills, undefined);
  assert.equal(agentInfo(legacy).skills_root, undefined);
  const skillPath = skills[0].path;
  const guidePath = '/local/docs/agent-quickstart.md';
  const info = agentInfo({
    ...legacy, skill_path: skillPath, guide_path: guidePath, skills_root: skillsRoot,
    skills: [{ ...skills[0], raw: 'not allowed' }, null, { name: '', path: '/fake' }, skills[1]],
  });
  assert.deepEqual(info.skills, skills);
  assert.equal(info.skills_root, skillsRoot);
  assert.equal(info.skill_path, skillPath);
  assert.equal(info.guide_path, guidePath);
  assert.equal(agentInfo({ ...legacy, skills: { name: 'homefolio' }, skills_root: 42 }).skills, undefined);
});

test('真实 MCP 检测结果仅接受完整、匹配当前权限的计数和可解析的调用时间', () => {
  const draft = {
    ok: true, server_name: 'homefolio', tool_count: 7, read_count: 6, draft_count: 1,
    scope: 'draft', ledger_name: fixture.ledger_name, last_used_at: null, detail: null,
  };
  const read = { ...draft, tool_count: 6, draft_count: 0, scope: 'read', last_used_at: '2026-12-10T03:45:02Z' };
  const failure = { ...read, ok: false, tool_count: 0, read_count: 0, detail: '本机 MCP 检测超时，请稍后重试。' };
  assert.deepEqual(agentVerifyResult({ ...draft, token: '_DO_NOT_EXPOSE_' }), draft);
  assert.deepEqual(agentVerifyResult(read), read);
  assert.deepEqual(agentVerifyResult(failure), failure);
  for (const invalid of [
    { server_name: 'other' }, { ok: 'true' }, { tool_count: 4 }, { read_count: 6.5 },
    { draft_count: -1 }, { last_used_at: 'not-a-time' }, { scope: 'read' }, { detail: 'unexpected' },
  ]) assert.throws(() => agentVerifyResult({ ...draft, ...invalid }));
  assert.throws(() => agentVerifyResult({ ...failure, detail: null }));
});

test('完整接入指令扫描全部官方 Skills，并用 status 回报账本、权限与安装结果', () => {
  const row = agentConnection({ ...fixture, scope: 'draft', token: 'RAW_GRANT_TOKEN' });
  const prompt = agentSetupPrompt(row, { skillsRoot, skills, guidePath: '/local/guide.md' });
  assert.ok(prompt.includes(JSON.stringify(skillsRoot)));
  assert.match(prompt, /所有 \*\/SKILL\.md/);
  assert.match(prompt, /homefolio.*future-skill/);
  assert.match(prompt, /调用 homefolio 的 status 工具.*账本.*访问范围.*汇报已安装的 Skills 名称/);
  assert.match(prompt, /不要打开或读取连接文件.*不要直接访问 SQLite.*核对并确认/);
  assert.doesNotMatch(prompt, /RAW_GRANT_TOKEN/);
  assert.match(agentSetupPrompt(row, { skills }), /官方 HomeFolio Skills 根目录.*\*\/SKILL\.md/);
});

test('只装 Skills 时扫描整个官方目录，也可从旧版 Skill 路径找到上级目录', () => {
  for (const prompt of [
    agentSkillsInstallPrompt({ skillsRoot, skills, guidePath: '/local/guide.md' }),
    agentSkillsInstallPrompt({ skillPath: skills[0].path }),
  ]) {
    assert.ok(prompt.includes(skillsRoot));
    assert.match(prompt, /\*\/SKILL\.md/);
    assert.match(prompt, /完整 Skill 文件夹.*列出名称/);
    assert.match(prompt, /Skills 不包含凭据.*不要打开或读取连接文件和 SQLite/);
    assert.doesNotMatch(prompt, /command:|--profile/);
  }
});

test('宿主配置按实际文件格式输出且只包含路径，Codex 额外提供注册命令', () => {
  const row = agentConnection(fixture);
  const codex = agentHostSnippet(row, 'codex');
  assert.match(codex.fileHint, /config\.toml/);
  assert.equal(codex.content, connectorConfig(row, 'toml'));
  assert.equal(codex.cliCommand, agentRegisterCommand(row, 'codex'));
  const antigravity = agentHostSnippet(row, 'antigravity');
  assert.match(antigravity.fileHint, /mcp_config\.json/);
  assert.equal(antigravity.content, connectorConfig(row, 'json'));
  const claude = agentHostSnippet(row, 'claude');
  assert.match(claude.fileHint, /\.claude\.json/);
  assert.deepEqual(JSON.parse(claude.content).mcpServers.homefolio, {
    ...JSON.parse(antigravity.content).mcpServers.homefolio, type: 'stdio',
  });
  const generic = agentHostSnippet(row, 'json');
  assert.match(generic.fileHint, /\.cursor\/mcp\.json/);
  assert.equal(generic.content, connectorConfig(row, 'json'));
  assert.equal(generic.cliCommand, undefined);
});

test('七项 MCP 能力和四张工作流卡如实区分查询和草稿权限', () => {
  assert.deepEqual(HOMEFOLIO_MCP_TOOLS.map(({ name }) => name),
    ['status', 'catalog', 'summary', 'holdings', 'cashflows', 'draft_status', 'create_draft']);
  assert.deepEqual(HOMEFOLIO_MCP_TOOLS.filter(({ access }) => access === 'draft').map(({ name }) => name), ['create_draft']);
  const read = agentWorkflowCards('read');
  const draft = agentWorkflowCards('draft');
  assert.deepEqual(read.map(({ title }) => title),
    ['资产与现金流总览', '按币种盘点核心持仓', '截图/文案生成更新草稿', '核对草稿与入账回执']);
  assert.deepEqual(read.filter(({ needsDraft }) => needsDraft).map(({ id }) => id), ['draft']);
  assert.equal(draft.some(({ needsDraft }) => needsDraft), false);
  assert.match(read[3].prompt, /同一 HomeFolio 连接.*draft_status/);
});

test('预计收支预检只接受有原币、可信期间和完整前后值的影响，不让损坏草稿提交', () => {
  const row = {
    index: 0,
    name: '示例',
    action: 'insert',
    before: null,
    after: {
      member_id: 1,
      direction: 'income',
      category_id: 1,
      name: '示例',
      currency: 'CNY',
      amount_original: '10',
    },
    error: null,
    evidence: {},
    candidates: [],
    cashflow_impact: {
      basis: 'original_currency_per_active_period',
      before_currency: null,
      after_currency: 'CNY',
      month: { before: '0.00', after: '10.00' },
      week: { before: '0.00', after: '2.31' },
    },
  };
  const batch = {
    id: 'test',
    domain: 'cashflow',
    source: 'agent',
    status: 'previewed',
    revision: 1,
    records: [{}],
    filename: '试用 Agent',
    result: null,
    error: null,
    created_at: '2026-12-01',
    updated_at: '2026-12-01',
    preview: { rows: [row], base_currency: 'CNY', as_of: '2026-12-01' },
  };
  assert.equal(
    importBatch(batch).preview?.rows[0].cashflow_impact?.week.after,
    '2.31',
  );
  assert.throws(() =>
    importBatch({
      ...batch,
      preview: {
        ...batch.preview,
        rows: [
          {
            ...row,
            cashflow_impact: { ...row.cashflow_impact, week: { after: 7 } },
          },
        ],
      },
    }),
  );
});
