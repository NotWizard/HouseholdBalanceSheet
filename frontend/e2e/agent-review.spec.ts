import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { expect, test } from '@playwright/test';

test('独立授权：用生成的 CLI 配置提议，在界面核对完整余额并确认，再回读和撤销', async ({
  page,
  request,
}) => {
  test.setTimeout(100_000);
  const token = randomUUID();
  const server = spawn(
    process.env.HBS_TEST_PYTHON ||
      (process.platform === 'win32' ? 'python' : 'python3'),
    ['e2e/server.py', process.env.HBS_E2E_PORT ?? '43871', '--paired'],
    {
      env: { ...process.env, HBS_TEST_UI_TOKEN: token },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  const exit = once(server, 'close'),
    lines = createInterface({ input: server.stdout });
  try {
    const announced = await Promise.race([
      once(lines, 'line'),
      exit.then(() => {
        throw new Error('Isolated app failed to start');
      }),
    ]);
    expect(announced[0]).toMatch(/^TEST_ORIGIN=http:\/\/127\.0\.0\.1:\d+$/);
    const origin = String(announced[0]).slice('TEST_ORIGIN='.length);
    await expect
      .poll(
        async () =>
          request
            .get(origin + '/health', { timeout: 750 })
            .then((r) => r.ok())
            .catch(() => false),
        { timeout: 20_000 },
      )
      .toBeTruthy();
    const headers = { 'X-HBS-Token': token };
    // Synthetic trusted App session only; do not send this header to any other origin.
    await page.route(origin + '/**', (route) =>
      route.continue({ headers: { ...route.request().headers(), ...headers } }),
    );
    const member = (
      await (
        await request.post(origin + '/api/v1/members', {
          headers,
          data: { name: '验收成员' },
        })
      ).json()
    ).data;
    const root = (
      await (
        await request.get(origin + '/api/v1/categories?type=asset', { headers })
      ).json()
    ).data[0];
    const middle = root.children[0],
      leaf = middle.children[0],
      name = '演示储备金';
    expect(
      (
        await request.post(origin + '/api/v1/holdings', {
          headers,
          data: {
            name,
            type: 'asset',
            currency: 'CNY',
            member_id: member.id,
            category_l1_id: root.id,
            category_l2_id: middle.id,
            category_l3_id: leaf.id,
            amount_original: '100',
            target_ratio: '3',
          },
        })
      ).ok(),
    ).toBe(true);
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto(origin + '/settings');
    await page.getByText('接入教程与官方 Skill', { exact: true }).click();
    await expect(page.getByLabel('官方 Skill 目录')).toHaveValue(
      /skills[\\/]homefolio$/,
    );
    await expect(page.getByLabel('本机教程文件')).toHaveValue(
      /agent-quickstart\.md$/i,
    );
    await page.getByText('接入教程与官方 Skill', { exact: true }).click();
    await page.getByLabel('连接名称').fill('演示 Agent');
    await page.getByLabel('访问范围').selectOption('draft');
    await page.getByRole('button', { name: '创建连接' }).click();
    const config = page.getByRole('textbox', { name: '宿主配置内容' });
    await expect(config).toBeVisible();
    const { command, args } = JSON.parse(await config.inputValue()).mcpServers
      .homefolio;
    // Only execute this fixture's known connector, never an arbitrary server-provided command.
    expect(args[0]).toBe(resolve('../backend/homefolio.py'));
    expect(args.at(-1)).toBe('mcp');
    const cli = (argv: string[], input?: object) =>
      spawnSync(command, [...args.slice(0, -1), ...argv], {
        encoding: 'utf8',
        timeout: 10_000,
        input: input ? JSON.stringify(input) : undefined,
      });
    await page.getByRole('button', { name: '检查宿主连接' }).click();
    await expect(page.getByText(/尚未收到成功调用/)).toBeVisible();
    const status = cli(['status']);
    expect(status.status).toBe(0);
    await page.getByRole('button', { name: '检查宿主连接' }).click();
    await expect(page.getByText(/最近一次成功调用/)).toBeVisible();
    const proposed = cli(['create-draft', '--stdin'], {
      domain: 'assets',
      request_id: randomUUID(),
      records: [
        {
          name,
          amount_original: '24',
          currency: 'CNY',
          member_id: member.id,
          category_l3_id: leaf.id,
          type: 'asset',
          evidence_text: '本地测试来源：该账户余额24元',
          measurement_kind: 'cash',
        },
      ],
    });
    expect(proposed.status, proposed.stderr).toBe(0);
    const { batch_id } = JSON.parse(proposed.stdout);
    const holdings = () => JSON.parse(cli(['holdings']).stdout).items;
    expect(Number(holdings()[0].amount_original)).toBe(100);
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 320);
    await page
      .locator('#agent-connections')
      .screenshot({ path: test.info().outputPath('agent-settings-320.png') });
    await page.getByRole('button', { name: '打开菜单' }).click();
    await page
      .getByRole('dialog', { name: '主导航' })
      .getByRole('link', { name: '数据导入', exact: true })
      .click();
    await page.getByRole('link', { name: '查看草稿' }).click();
    await expect(page).toHaveURL(new RegExp('batch=' + batch_id));
    await page.reload();
    await expect(
      page.getByRole('heading', { name: '核对 Agent 草稿' }),
    ).toBeVisible();
    const pick = page.getByRole('checkbox', {
      name: new RegExp('选择第.*' + name),
    });
    await expect(pick).toBeDisabled();
    await page.getByRole('button', { name: '更正', exact: true }).click();
    await page.getByLabel(/^我已核对：这是该条目的完整余额/).check();
    await page.getByRole('button', { name: '保存并重新预检' }).click();
    await expect(pick).toBeEnabled();
    await expect(pick).not.toBeChecked();
    await pick.check();
    await page.getByRole('button', { name: '确认更新 1 行' }).click();
    const confirm = page.getByRole('dialog', { name: '确认更新账本' });
    await expect(confirm).toContainText(name);
    await expect(confirm).toContainText(/100(\.0+)? CNY → 24(\.0+)? CNY/);
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 320);
    await confirm.screenshot({
      animations: 'disabled',
      path: test.info().outputPath('agent-confirm-320.png'),
    });
    await confirm.getByRole('button', { name: '确认提交' }).click();
    await expect(
      page.getByRole('heading', { name: 'Agent 草稿回执' }),
    ).toBeVisible();
    expect(Number(holdings()[0].amount_original)).toBe(24);
    expect(
      JSON.parse(cli(['draft-status', batch_id]).stdout).receipt.updated,
    ).toBe(1);
    await page.getByRole('link', { name: '返回待确认列表' }).click();
    await expect(page.getByRole('link', { name: '查看草稿' })).toHaveCount(0);

    const cats = JSON.parse(cli(['catalog']).stdout).cashflow_categories;
    const plan = {
      name: '演示房租',
      member_id: member.id,
      category_id: cats.find(
        (c: { direction: string }) => c.direction === 'expense',
      ).id,
      amount_original: '600',
      direction: 'expense',
      currency: 'CNY',
      frequency_unit: 'month',
      interval: 1,
    };
    const saved = (
      await (
        await request.post(origin + '/api/v1/cashflows/items', {
          headers,
          data: plan,
        })
      ).json()
    ).data;
    const scheduled = cli(['create-draft', '--stdin'], {
      domain: 'cashflow',
      request_id: randomUUID(),
      records: [
        {
          ...plan,
          amount_original: '650',
          effective_from: '2099-10-01',
          existing_id: saved.id,
          evidence_text: '示例续租约：新月租从十月生效',
        },
      ],
    });
    expect(scheduled.status, scheduled.stderr).toBe(0);
    const scheduledId = JSON.parse(scheduled.stdout).batch_id;
    // The link alone identifies a cashflow draft even without a domain query.
    await page.goto(origin + '/import?batch=' + scheduledId);
    await expect(
      page.getByText(/生效时月均：600\.00 CNY → 650\.00 CNY/),
    ).toBeVisible();
    await expect(page.getByText(/旧计划在 2099-09-30 结束/)).toBeVisible();
    const cashPick = page.getByRole('checkbox', { name: /选择第.*演示房租/ });
    await expect(cashPick).not.toBeChecked();
    await cashPick.check();
    await page.getByRole('button', { name: '确认更新 1 行' }).click();
    await expect(confirm).toContainText('将从 2099-10-01 起另建新计划');
    await confirm.getByRole('button', { name: '确认提交' }).click();
    await expect(
      page.getByRole('heading', { name: 'Agent 草稿回执' }),
    ).toBeVisible();
    const receipt = JSON.parse(
      cli(['draft-status', scheduledId]).stdout,
    ).receipt;
    expect(receipt.rollovers).toMatchObject([
      { previous_id: saved.id, effective_from: '2099-10-01' },
    ]);
    const plans = (
      await (
        await request.get(origin + '/api/v1/cashflows/items', { headers })
      ).json()
    ).data;
    expect(
      plans.find((r: { id: number }) => r.id === saved.id).effective_to,
    ).toBe('2099-09-30');
    expect(
      Number(
        plans.find(
          (r: { id: number }) => r.id === receipt.rollovers[0].successor_id,
        ).amount_original,
      ),
    ).toBe(650);

    await page.goto(origin + '/settings');
    await page.setViewportSize({ width: 1280, height: 760 });
    await page.getByRole('button', { name: '接入配置' }).click();
    await page
      .locator('#agent-connections')
      .screenshot({ path: test.info().outputPath('agent-settings-1280.png') });
    await page.getByRole('button', { name: '撤销连接' }).click();
    const revoke = page.getByRole('dialog', { name: '撤销此连接？' });
    await revoke.getByRole('button', { name: '撤销连接' }).click();
    await expect(page.getByText('连接已撤销。')).toBeVisible();
    expect(cli(['status']).status).not.toBe(0);
  } finally {
    lines.close();
    if (server.exitCode === null) server.kill('SIGTERM');
    await exit;
  }
});
