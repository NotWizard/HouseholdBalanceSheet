import { expect, test } from '@playwright/test';

test('桌面更新：忽略迟到的初始状态，错误在原弹窗可重试，待处理安装不会重复或误关', async ({ page }) => {
  // Test only: simulate the preload boundary; no binary is downloaded or installed.
  await page.addInitScript(() => {
    const noop = async () => null;
    const callbacks = new Set<(value: unknown) => void>();
    const publish = (status: string) => callbacks.forEach(cb => cb({ status, latestVersion: '0.6.1' }));
    let attempts = 0;
    Object.assign(window, { __HBS_DESKTOP__: {
      isDesktop: true,
      api: {
        json: { get: async (path: string) => (await fetch('/api/v1' + path)).json(), post: noop, put: noop, delete: noop },
        binary: { get: noop, post: noop }, form: { post: noop },
      },
      updates: {
        onUpdateStateChanged: (cb: (value: unknown) => void) => { callbacks.add(cb); return () => callbacks.delete(cb); },
        getState: () => {
          publish('downloaded');
          return Promise.resolve({ status: 'idle' });
        },
        checkForUpdates: noop, downloadUpdate: noop,
        installUpdate: async () => {
          document.documentElement.dataset.installAttempts = String(++attempts);
          if (attempts === 1) throw new Error('test-only failure');
          await new Promise<void>(resolve => window.addEventListener('complete-test-install', () => resolve(), { once: true }));
        },
      },
    } });
  });
  await page.goto('/#/settings');
  const settingsEntry = page.getByRole('button', { name: '安装并重启', exact: true });
  await expect(settingsEntry).toBeVisible();
  await settingsEntry.press('Enter');
  const confirm = page.getByRole('dialog', { name: '确认升级到新版本' });
  const install = confirm.getByRole('button', { name: '立即升级并重启' });
  await expect(confirm.getByRole('button', { name: '稍后再说' })).toBeFocused();
  await install.press('Enter');
  await expect(confirm.getByRole('alert')).toHaveText('安装更新失败，请重试。');
  await install.evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await expect(install).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(confirm).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-install-attempts', '2');
  await page.evaluate(() => window.dispatchEvent(new Event('complete-test-install')));
  await expect(confirm).toHaveCount(0);
  await expect(settingsEntry).toBeFocused();
  const sidebarEntry = page.getByRole('button', { name: '立即安装更新' });
  await sidebarEntry.press('Enter');
  await confirm.getByRole('button', { name: '稍后再说' }).press('Enter');
  await expect(sidebarEntry).toBeFocused();
});
