import { expect, test } from '@playwright/test';

const routes = [
  ['总览', '/'], ['分析看板', '/analytics'], ['资产负债录入', '/entry'], ['现金流', '/cashflow'],
  ['成员管理', '/members'], ['数据导入', '/import'], ['设置', '/settings'],
] as const;

for (const width of [320, 768, 1440]) {
  test(`全部页面在 ${width}px 可导航、直访和单向滚动`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    for (const [label, path] of routes) {
      if (width === 320) await page.getByRole('button', { name: '打开菜单' }).click();
      const link = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: label, exact: true });
      await expect(link).toHaveAttribute('href', path);
      await link.click();
      await expect(page).toHaveURL(url => url.pathname === path);
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('main header').first()).toHaveCSS('border-bottom-width', '0px');
      if (path === '/analytics') {
        const views = page.getByRole('navigation', { name: '分析视图' });
        await expect(views).toHaveCSS('border-bottom-width', '0px');
        await expect(views.locator('a[aria-current="page"]')).toHaveCount(1);
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width !== 320) await expect(link).toHaveAttribute('aria-current', 'page');
    }
    expect(errors).toEqual([]);
  });
}

test('键盘可跳过导航、退出移动菜单并返回触发器', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: '跳到主要内容' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const trigger = page.getByRole('button', { name: '打开菜单' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: '主导航' });
  await expect(dialog.getByRole('button', { name: '关闭菜单' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('link', { name: '总览', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('单一路由资源失败仍能从导航恢复', async ({ page }) => {
  await page.route('**/assets/MembersPage-*.js', route => route.abort());
  await page.goto('/members');
  await expect(page.getByRole('alert')).toContainText('页面出现问题');
  await page.getByRole('link', { name: '设置', exact: true }).click();
  await expect(page.getByLabel('显示主题')).toBeVisible();
});

test('主题服从系统，显式选择跨刷新，恢复系统后继续响应系统偏好', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/settings');
  const theme = page.getByLabel('显示主题');
  await expect(theme).toHaveValue('system');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await theme.selectOption('light');
  await page.reload();
  await expect(theme).toHaveValue('light');
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await theme.selectOption('system');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark/);
});
