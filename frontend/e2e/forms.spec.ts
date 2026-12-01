import { expect, test, type Route } from '@playwright/test';

test('成员：慢读不误报空账本，连续提交仅写一次，失败保留输入，回车重试写入真实本地 API', async ({page}) => {
  const label = '成员名称';
  const name = '表单验收-' + Date.now();
  let writes = 0;
  let finishRead!: () => void, finishWrite!: () => void;
  const read = new Promise<void>(resolve => { finishRead = resolve; });
  const write = new Promise<void>(resolve => { finishWrite = resolve; });
  await page.route('**/api/v1/members', async (route) => {
    if (route.request().method() === 'GET') { await read; return route.continue(); }
    if (++writes === 1) {
      await write;
      return route.fulfill({status:503, json:{code:5000, message:'测试服务暂不可用', data:null}});
    }
    await route.continue();
  });
  await page.goto('/members');
  await expect(page.getByText('正在读取成员…')).toBeVisible();
  await expect(page.getByText('还没有成员，先添加一个吧')).toHaveCount(0);
  finishRead();
  const input = page.getByRole('textbox', {name:label});
  await input.fill(name);
  await input.evaluate(elem => {
    const form = (elem as HTMLInputElement).form!;
    form.requestSubmit(); form.requestSubmit();
  });
  await expect(page.getByRole('button', {name:'添加成员'})).toBeDisabled();
  await expect.poll(() => writes).toBe(1);
  finishWrite();
  await expect(page.getByRole('alert')).toHaveText('测试服务暂不可用');
  await expect(input).toHaveValue(name);
  await input.press('Enter');
  await expect(page.getByRole('cell', {name, exact:true})).toBeVisible();
  await expect(input).toHaveValue('');
  await page.reload();
  await expect(page.getByRole('cell', {name, exact:true})).toBeVisible();
  expect(writes).toBe(2);
});

test('旧 CSV：切换文件并依次收到新、旧预检结果时，新文件不能被旧预检覆盖', async ({page}) => {
  let first!: Route, count = 0;
  const csv = (name:string) => ({name, mimeType:'text/csv',buffer:Buffer.from('name,amount\n示例,10')});
  const preview = (name:string) => ({code:0,data:{total_rows:1,inserted_rows:1,updated_rows:0,failed_rows:0,
    rows:[{row:1,name,action:'insert',error:null}]}});
  await page.route('**/api/v1/imports/preview', async route => {
    if (++count === 1) { first = route; return; }
    await route.fulfill({json:preview('新文件数据')});
  });
  await page.goto('/import');
  await page.getByRole('button', {name:'CSV 导入', exact:true}).click();
  await page.getByRole('button', {name:'使用旧版 CSV 兼容'}).click();
  const file = page.getByLabel('选择 CSV 文件（UTF-8 编码）');
  await file.setInputFiles(csv('old.csv'));
  await page.getByRole('button', {name:'预检',exact:true}).click();
  await expect.poll(() => count).toBe(1);
  await file.setInputFiles(csv('new.csv'));
  await expect(page.getByRole('button', {name:'提交导入',exact:true})).toBeDisabled();
  await page.getByRole('button', {name:'预检',exact:true}).click();
  await expect(page.getByRole('cell', {name:'新文件数据'})).toBeVisible();
  const late = page.waitForResponse(response => response.url().endsWith('/imports/preview'));
  await first.fulfill({json:preview('已过期旧数据')});
  await late;
  await expect(page.getByRole('cell', {name:'新文件数据'})).toBeVisible();
  await expect(page.getByRole('cell', {name:'已过期旧数据'})).toHaveCount(0);
});

test('录入：分类披露层可独立退出并回焦，键盘可选择币种和提交', async ({page,request}) => {
  await request.post('/api/v1/members',{data:{name:'录入验收-' + Date.now()}});
  await page.goto('/entry');
  await page.getByRole('button',{name:'新增条目',exact:true}).click();
  const dialog = page.getByRole('dialog',{name:'新增条目'});
  const name = '键盘条目-' + Date.now();
  await dialog.getByRole('textbox',{name:'名称',exact:true}).fill(name);
  const category = dialog.getByRole('button',{name:'分类',exact:true});
  await category.press('Enter');
  const search = dialog.getByRole('textbox',{name:'搜索分类'});
  await expect(search).toBeFocused();
  await search.press('Escape');
  await expect(category).toBeFocused();
  await expect(dialog).toBeVisible();
  await category.press('Enter');
  await search.fill('活期');
  await dialog.getByRole('button',{name:/.*\/.*活期.*/}).first().press('Enter');
  const currency = dialog.getByRole('combobox',{name:'币种',exact:true});
  await currency.fill('CNY'); await currency.press('Enter');
  const amount = dialog.getByRole('textbox',{name:'金额',exact:true});
  await amount.fill('123.45');
  await amount.press('Enter');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('cell',{name,exact:true})).toBeVisible();
});

test('现金流：保存期间不能关闭或重复提交，第一次失败可保留草稿并重试', async ({page,request}) => {
  await request.post('/api/v1/members',{data:{name:'收支验收-' + Date.now()}});
  let writes=0, release!: () => void;
  const wait = new Promise<void>(resolve => { release=resolve; });
  await page.route('**/api/v1/cashflows/items', async route => {
    if (route.request().method() !== 'POST' || ++writes !== 1) return route.continue();
    await wait; await route.fulfill({status:503,json:{code:5000,message:'暂时不能保存',data:null}});
  });
  await page.goto('/cashflow');
  await page.getByRole('button',{name:'新增项目'}).click();
  const dialog = page.getByRole('dialog',{name:'新增收支估算'});
  const title = '现金流验收-' + Date.now();
  const name = dialog.getByLabel('项目名称');
  await name.fill(title);
  await dialog.getByLabel('每周期估算金额').fill('3200');
  await name.press('Enter');
  await expect(name).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  release();
  await expect(dialog.getByRole('alert')).toHaveText('暂时不能保存');
  await expect(name).toHaveValue(title);
  await dialog.getByRole('button',{name:'保存项目'}).click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  await expect(page.getByText(title,{exact:true})).toBeVisible();
  expect(writes).toBe(2);
});

test('设置：键盘保存后可刷新回读，改变 AI 接收地址立即丢弃旧密钥草稿', async ({page}) => {
  await page.goto('/settings');
  const threshold = page.getByLabel('再平衡阈值(%)');
  await threshold.fill('4.25');
  await threshold.press('Enter');
  await expect(page.getByText('设置已保存',{exact:true})).toBeVisible();
  await page.reload();
  await expect(threshold).toHaveValue('4.25');
  await page.getByRole('button',{name:'新增服务配置'}).click();
  const key = page.getByLabel(/^API Key/);
  await key.fill('synthetic-test-value');
  await page.getByLabel(/^API Base URL/).fill('https://example.invalid/v1');
  await expect(key).toHaveValue('');
});

test('新版现金流 CSV：不信任坏预检，明确确认后仅提交真实新文件的行', async ({page,request}) => {
  const member = 'CSV成员-' + Date.now(), name = 'CSV月薪-' + Date.now();
  await request.post('/api/v1/members', {data:{name:member}});
  await page.goto('/import?domain=cashflow');
  await page.getByRole('button',{name:'CSV 导入',exact:true}).click();
  const choose = page.getByLabel('选择 CSV',{exact:true});
  const upload = page.getByRole('button',{name:'上传并预检'});
  const data = Buffer.from(`direction,name,member,category,currency,amount_original,frequency_unit,interval\nincome,${name},${member},工资,CNY,3200,month,1`);
  await choose.setInputFiles({name:'first.csv',mimeType:'text/csv',buffer:data});
  await page.route('**/api/v1/imports/batches/csv',route=>route.fulfill({json:{code:0,data:{status:'previewed',records:[{}],preview:{rows:[{action:'insert'}]}}}}),{times:1});
  await upload.click();
  await expect(page.getByRole('alert')).toContainText('导入结果格式异常');
  await expect(page.getByRole('button',{name:/确认更新 \d/})).toHaveCount(0);
  await choose.setInputFiles({name:'second.csv',mimeType:'text/csv',buffer:data});
  await upload.click();
  await expect(page.getByRole('checkbox',{name:new RegExp(name)})).toBeChecked();
  await page.getByRole('button',{name:'确认更新 1 行'}).click();
  await page.getByRole('dialog',{name:'确认更新账本'}).getByRole('button',{name:'确认提交'}).click();
  await expect(page.getByRole('status')).toContainText('提交完成：新增 1 项');
  await page.goto('/cashflow');
  await expect(page.getByText(name,{exact:true})).toBeVisible();
});
