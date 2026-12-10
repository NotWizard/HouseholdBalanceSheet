import { expect, test } from '@playwright/test';

test('图标侧栏与主题跨刷新，设置分区可跳转，减少动态时首页保留静态棱镜', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  const prismChunks: string[] = [];
  page.on('request', request => {
    if (/\/assets\/three[^/]*\.js$/.test(new URL(request.url()).pathname)) prismChunks.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('.ledger-prism svg')).toBeVisible();
  await expect(page.locator('.ledger-prism canvas')).toHaveCount(0);
  expect(prismChunks).toEqual([]);
  await page.getByRole('button', { name: '收起侧边栏' }).press('Enter');
  await expect(page.locator('.ledger-rail')).toHaveCSS('width', '72px');
  await page.getByRole('button', { name: '切换为深色主题' }).press('Enter');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByRole('button', { name: '展开侧边栏' })).toHaveAttribute('aria-expanded', 'false');
  const nav = page.getByRole('navigation', { name: '主导航' });
  for (const name of ['总览', '分析看板', '资产负债录入', '现金流', '成员管理', '数据导入', '设置']) {
    await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await nav.getByRole('link', { name: '设置', exact: true }).press('Enter');
  const theme = page.getByLabel('显示主题');
  await expect(theme).toHaveValue('dark');
  await page.getByRole('navigation', { name: '设置分区' }).getByRole('link', { name: '显示外观' }).press('Enter');
  await expect(page.getByRole('region', { name: '显示外观' })).toBeFocused();
  await theme.selectOption('light');
  await expect(page.getByRole('button', { name: '切换为深色主题' })).toBeVisible();
});
