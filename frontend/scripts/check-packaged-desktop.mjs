// Run against a packaged Mac executable, never the user's installed ledger.
import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executable = process.argv[2];
if (!executable) throw new Error('Pass the packaged .app/Contents/MacOS executable path.');
const profile = await mkdtemp(join(tmpdir(), 'homefolio-desktop-check-'));
const env = { ...process.env, HBS_DESKTOP_USER_DATA_DIR: profile, HBS_AGENT_PROFILE_DIR:join(profile,'pairing profiles'),
  HBS_ENABLE_BOOTSTRAP_SNAPSHOT: 'false', HBS_ENABLE_SCHEDULER: 'false' };
let connector;
function query(action) {
  return JSON.parse(execFileSync(connector.command,[...connector.args.slice(0,-1),action],
    {cwd:profile,env:{...env,PATH:''},timeout:45000,encoding:'utf8'}));
}
try {
  for (const firstRun of [true, false]) {
    const app = await electron.launch({ executablePath: resolve(executable), env });
    try {
      expect(await app.evaluate(({ app }) => app.getPath('userData'))).toBe(profile);
      const page = await app.firstWindow();
      const nav = page.getByRole('navigation', { name: '主导航' });
      await expect(nav).toBeVisible({ timeout: 45000 });
      await nav.getByRole('link', { name: '成员管理' }).click();
      if (firstRun) {
        await page.getByLabel('成员名称', {exact:true}).fill('独立验收成员');
        await page.getByRole('button', { name: '添加成员' }).click();
      }
      await expect(page.getByRole('cell', { name: '独立验收成员', exact: true })).toBeVisible();
      await nav.getByRole('link', { name: '设置' }).click();
      if (firstRun) {
        await page.getByLabel('连接名称').fill('打包验收');
        await page.getByRole('button',{name:'创建连接'}).click();
        const config=page.getByLabel('宿主配置内容');await expect(config).toBeVisible();
        connector=JSON.parse(await config.inputValue()).mcpServers.homefolio;
        expect(connector.command).toContain('.app/Contents/Resources/');
        expect(query('status').scope).toBe('read');
      } else {
        expect(query('catalog').members.some(m=>m.name==='独立验收成员')).toBe(true);
        await page.getByRole('button',{name:'撤销连接'}).click();
        await page.getByRole('dialog',{name:'撤销此连接？'}).getByRole('button',{name:'撤销连接'}).click();
        await expect(page.getByText('连接已撤销。')).toBeVisible();
        expect(()=>query('status')).toThrow();
      }
      const theme = page.getByLabel('显示主题');
      if (firstRun) await theme.selectOption('dark');
      await expect(theme).toHaveValue('dark');
      await expect(page.locator('html')).toHaveClass(/dark/);
      await nav.getByRole('link', { name: '分析看板' }).click();
      await page.getByRole('link', { name: '币种总览' }).click();
      await page.reload();
      await expect(page.getByRole('link', { name: '币种总览' })).toHaveAttribute('aria-current', 'page');
    } finally {
      await app.close();
    }
  }
  console.log('PASS: packaged Electron cold start, IPC write, bundled connector without PATH, restart/revoke, theme and deep-link refresh');
} finally {
  await rm(profile, { recursive: true, force: true });
}
