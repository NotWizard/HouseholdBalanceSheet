import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';

test('AI 设置与预检：失败不残留保存提示，原余额只在核对完整余额并勾选后被替换', async ({page, request}) => {
  const name = '覆盖核对样本', model = 'test-model';
  const mid = (await (await request.post('/api/v1/members', {data:{name:'核对成员'}})).json()).data.id;
  const tree = (await (await request.get('/api/v1/categories?type=asset')).json()).data;
  const root = tree[0], middle = root.children[0], leaf = middle.children[0];
  const holding = {name, member_id:mid, category_l1_id:root.id, category_l2_id:middle.id, category_l3_id:leaf.id,
    type:'asset', currency:'CNY', amount_original:'100', target_ratio:'3'};
  const created = await request.post('/api/v1/holdings', {data:holding});
  expect(created.ok()).toBeTruthy();
  let failList = true;
  const server = createServer(async (req, res) => {
    if (req.url === '/models') {
      res.writeHead(failList ? 401 : 200, {'Content-Type':'application/json'});
      res.end(JSON.stringify({data:[{id:model}]})); return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    const output = body.text.format.schema.properties.value ? {value:314} : {records:[{
      name, member_id:mid, category_l3_id:leaf.id, type:'asset', currency:'CNY', amount_original:'17',
      source_file_id:'notes', account_label:'示例账户', evidence_text:'该账户余额为 17', measurement_kind:'cash',
    }]};
    res.end(JSON.stringify({output:[{content:[{type:'output_text',text:JSON.stringify(output)}]}]}));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const provider = (await (await request.post('/api/v1/ai/providers', {data:{provider:'custom',name:'隔离测试服务',
      base_url:`http://127.0.0.1:${(server.address() as AddressInfo).port}`,protocol:'responses',model,allow_local_http:true,is_default:true}})).json()).data;
    await page.goto('/settings');
    await expect(page.getByLabel(/^API Base URL/)).toHaveValue(provider.base_url);
    await page.getByLabel(/^API Key/).fill('synthetic-ui-key');
    await page.getByRole('button',{name:'保存配置'}).click();
    await page.getByRole('button',{name:'获取模型列表'}).click();
    await expect(page.getByRole('alert')).toContainText('401');
    await expect(page.getByRole('status').filter({hasText:/已保存|会话/})).toHaveCount(0);
    failList = false;
    await page.getByRole('button',{name:'获取模型列表'}).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByRole('button',{name:'测试连接'}).click();
    await expect(page.getByText(/连接：已验证/)).toBeVisible();
    await page.getByRole('link',{name:'数据导入',exact:true}).click();
    await page.getByRole('button',{name:'AI 导入更新',exact:true}).click();
    await page.getByLabel('补充说明').fill('该账户余额为17，不代表所有账户');
    await page.getByLabel(/^我确认将以上图片/).check();
    await page.getByRole('button',{name:'生成识别草稿'}).click();
    await page.getByRole('button',{name:'生成更新预检'}).click({timeout:15000});
    const pick = page.getByRole('checkbox',{name:new RegExp(name)});
    await expect(pick).toBeDisabled();
    await page.getByRole('button',{name:'更正',exact:true}).click();
    await page.getByLabel(/^我已核对：这是该条目的完整余额/).check();
    await page.getByRole('button',{name:'保存并重新预检'}).click();
    await expect(pick).toBeEnabled();
    await expect(pick).not.toBeChecked();
    await pick.check();
    await page.getByRole('button',{name:'确认更新 1 行'}).click();
    await page.getByRole('button',{name:'确认提交'}).click();
    await expect(page.getByText(/已提交：新增 0 项，更新 1 项/)).toBeVisible();
    const final = (await (await request.get('/api/v1/holdings?member_id='+mid)).json()).data;
    expect(final).toHaveLength(1);
    expect(final[0]).toMatchObject({name, amount_original:17, target_ratio:3});
  } finally { server.closeAllConnections(); await new Promise<void>(resolve=>server.close(()=>resolve())); }
});
