// Run against a packaged Mac executable, never the user's installed ledger.
import { _electron as electron, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executable = process.argv[2];
if (!executable) throw new Error('Pass the packaged .app/Contents/MacOS executable path.');
const profile = await mkdtemp(join(tmpdir(), 'homefolio-desktop-check-'));
const env = { ...process.env, HBS_DESKTOP_USER_DATA_DIR: profile,
  HBS_ENABLE_BOOTSTRAP_SNAPSHOT: 'false', HBS_ENABLE_SCHEDULER: 'false' };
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
  console.log('PASS: packaged Electron cold start, IPC write, quit/reopen, theme and deep-link refresh');
} finally {
  await rm(profile, { recursive: true, force: true });
}
