import assert from 'node:assert/strict';
import test from 'node:test';
import {
  agentConnection,
  agentInfo,
  connectorConfig,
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
