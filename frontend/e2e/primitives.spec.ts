import { test, expect } from '@playwright/test';

for (const width of [320, 1280]) {
  test(`录入弹窗：键盘选币、说明浮层与关闭回焦（${width}px）`, async ({ page }) => {
    await page.setViewportSize({ width, height: 650 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/v1/members', route => route.fulfill({ json: {
      code: 0, message: 'ok', trace_id: null, data: [{ id: 1, family_id: 1, name: '测试成员', created_at: '', updated_at: '' }],
    } }));
    await page.goto('/entry');
    const create = page.getByRole('button', { name: '新增条目' });
    await create.focus();
    await create.press('Enter');
    const panel = page.getByRole('dialog', { name: '新增条目' });
    const owner = panel.getByLabel('成员', { exact: true });
    await expect(owner).toBeFocused();
    await create.evaluate(el => (el as HTMLElement).focus());
    await expect(owner).toBeFocused(); // The background cannot take focus while modal.
    expect(await panel.evaluate(el => el.matches(':modal'))).toBeTruthy();
    expect(await panel.evaluate(el => getComputedStyle(el).animationName)).toBe('none');
    // Changes in parent form state cannot steal focus from the active field.
    const name = panel.getByRole('textbox', { name: '名称', exact: true });
    await name.pressSequentially('HomeFolio');
    await expect(name).toHaveValue('HomeFolio');
    await expect(name).toBeFocused();

    const currency = panel.getByRole('combobox', { name: '币种', exact: true });
    expect((await currency.boundingBox())?.height).toBe((await owner.boundingBox())?.height);
    await currency.focus();
    await currency.press('ArrowDown');
    const list = panel.getByRole('listbox');
    await expect(list).toBeVisible();
    await currency.fill('dollar');
    await currency.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(list).toBeVisible();
    await currency.press('ArrowDown');
    const target = await list.getByRole('option', { selected: true }).innerText();
    await currency.press('Enter');
    await expect(currency).toHaveValue(target.trim());
    await expect(list).toHaveCount(0);
    await currency.press('ArrowDown');
    await currency.press('Escape');
    await expect(panel).toBeVisible();
    await expect(list).toHaveCount(0);
    await expect(currency).toBeFocused();

    const help = panel.getByRole('button', { name: '金额输入说明' });
    await help.focus();
    const tip = panel.getByRole('tooltip');
    await expect(tip).toBeVisible();
    const rect = (await tip.boundingBox())!;
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    expect(rect.y).toBeGreaterThanOrEqual(0);
    expect(rect.y + rect.height).toBeLessThanOrEqual(650);
    await help.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(panel).toBeVisible();
    await help.press('Enter');
    await expect(tip).toBeVisible();
    await help.press('Tab');
    await expect(tip).toHaveCount(0);
    await help.hover();
    await expect(tip).toBeVisible();
    const hoverBox = (await tip.boundingBox())!;
    await page.mouse.move(hoverBox.x + hoverBox.width / 2, hoverBox.y + hoverBox.height / 2, { steps: 18 });
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(create).toBeFocused();
    await create.press('Enter');
    await page.mouse.click(1, 1);
    await expect(panel).toHaveCount(0);
    await expect(create).toBeFocused();

    await page.goto('/cashflow');
    const newCashflow = page.getByRole('button', { name: '新增项目' });
    await expect(newCashflow).toBeEnabled();
    await newCashflow.press('Enter');
    const drawer = page.getByRole('dialog', { name: '新增收支估算' });
    await expect(drawer).toBeVisible();
    const drawerRect = (await drawer.boundingBox())!;
    expect(drawerRect.x + drawerRect.width).toBeCloseTo(width, 0);
    expect(drawerRect.height).toBeCloseTo(650, 0);
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });
}

test('日期草稿可用键盘成对应用，错误区间不提交，跨月和快捷范围可回填', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route('**/api/v1/analytics/date-bounds', route => route.fulfill({ json: {
    code: 0, message: 'ok', data: { start_date: '2024-01-01', end_date: '2025-02-01' },
  } }));
  await page.goto('/analytics');
  const form = page.getByRole('form', { name: '时间区间' });
  const start = form.getByLabel('开始日期');
  const end = form.getByLabel('结束日期');
  const apply = form.getByRole('button', { name: '应用区间' });
  await expect(start).toHaveValue('2024-01-01');
  await start.fill('2024-11-30');
  await end.fill('2024-11-01');
  await apply.press('Enter');
  await expect(end).toBeFocused();
  expect(await end.evaluate((el: HTMLInputElement) => el.validity.rangeUnderflow)).toBe(true);
  await end.fill('2024-12-01');
  await apply.press('Enter');
  await expect(form).toContainText('已选 2 天');
  await expect(apply).toBeDisabled();
  await form.getByRole('button', { name: '近3个月' }).press('Enter');
  await expect(form.getByRole('button', { name: '近3个月' })).toBeFocused();
  await expect(start).toHaveValue('2024-11-01');
  await expect(end).toHaveValue('2025-02-01');
  await page.reload();
  await expect(form.getByRole('button', { name: '近3个月' })).toHaveAttribute('aria-pressed', 'true');
});
