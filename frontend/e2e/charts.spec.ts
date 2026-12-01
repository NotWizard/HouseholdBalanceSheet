import { expect, test, type Page } from '@playwright/test';

const days = ['2026-10-28','2026-10-29','2026-10-30'];
const longName = '长期投资组合 / US Growth Fund — ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const summary = { currency:'USD', total_asset:120, total_liability:50, net_asset:70,
  total_asset_base:840, total_liability_base:350, net_asset_base:490, asset_count:1, liability_count:1 };
const holding = {id:1,type:'asset',name:longName,currency:'USD',category_path:'投资组合',amount_original:120, amount_base:840,share_pct:100};
const debt = {...holding,id:2,type:'liability',name:'应付款',amount_original:50,amount_base:350};
const fixtures: Record<string, unknown> = {
  'date-bounds':{start_date:days[0],end_date:days[2]},
  trend:{dates:days,total_asset:[100,110,120],total_liability:[150,100,50],net_asset:[-50,10,70]},
  sankey:{nodes:[{id:'m',name:'测试成员',depth:0,node_type:'member',amount:120},{id:'h',name:longName,depth:1,node_type:'holding',holding_type:'asset',amount:120}],links:[{source:'m',target:'h',value:120}]},
  volatility:[{asset:longName,volatility:0.125,sample_size:53,insufficient_data:false},{asset:'新资产',volatility:null,sample_size:1,insufficient_data:true}],
  correlation:{assets:[longName,'新资产'],matrix:[[1,null],[null,1]]},
  'currency-overview': { currencies:[summary],details:{USD:{summary,items:[holding,debt],asset_breakdown:[holding],liability_breakdown:[debt]}} },
};
async function chartData(page: Page) {
  await page.route('**/api/v1/analytics/**', async route => {
    const key = new URL(route.request().url()).pathname.split('/').pop()!;
    if (!(key in fixtures)) return route.continue();
    return route.fulfill({json:{code:0,message:'ok',data:fixtures[key],trace_id:null}});
  });
}

for (const width of [320,1280]) {
  test(`生产图表：${width}px、减少动态、键盘读取、分享筛选与后退`, async ({page}, info) => {
    await page.setViewportSize({width,height:800});
    await page.emulateMedia({reducedMotion:'reduce',colorScheme:width === 320 ? 'dark' : 'light'});
    await chartData(page);
    await page.goto('/analytics?view=risk');
    const region = page.getByRole('navigation',{name:'分析视图'});
    await expect(region.getByRole('link',{name:'风险与配置'})).toHaveAttribute('aria-current','page');
    const volatility = page.locator('figure').filter({hasText:'资产波动率数据表'});
    await expect(volatility.locator('svg text').filter({hasText:'12.5%'})).toBeVisible();
    await volatility.locator('summary').press('Enter');
    await expect(volatility.getByRole('row',{name:/新资产 样本不足 1/})).toBeVisible();
    const matrix = page.locator('figure').filter({hasText:'相关性矩阵数据表'});
    await matrix.locator('summary').press('Space');
    await expect(matrix.getByRole('cell',{name:'样本不足'})).toHaveCount(2);
    await region.getByRole('link',{name:'币种总览'}).click();
    await expect(page.getByRole('combobox',{name:'筛选币种'})).toHaveValue('USD');
    await expect(page).toHaveURL(/currency=USD/);
    const fx = page.locator('figure').filter({hasText:'各币种对比数据表'});
    await expect(fx.locator('svg')).toBeVisible();
    await fx.locator('summary').press('Enter');
    await expect(fx.getByRole('row',{name:/USD 840.00 350.00 490.00/})).toBeVisible();
    await expect(page.locator('figure svg')).toHaveCount(3);
    await info.attach('currency-'+width,{path:await page.screenshot({fullPage:true,path:info.outputPath('currency-'+width+'.png')}).then(() => info.outputPath('currency-'+width+'.png')),contentType:'image/png'});
    await page.goBack();
    await expect(region.getByRole('link',{name:'风险与配置'})).toHaveAttribute('aria-current','page');
    await region.getByRole('link',{name:'整体概览'}).click();
    await expect(page.locator('figure svg')).toHaveCount(2);
    await page.getByText('资产趋势数据表',{exact:true}).press('Enter');
    await expect(page.getByRole('row',{name:'2026-10-28 100.00 150.00 -50.00'})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('图表资源失败后页面导航和数据表仍可操作',async ({page}) => {
  await chartData(page);
  await page.route('**/assets/TrendChart-*.js',route => route.abort());
  await page.goto('/analytics?view=overview');
  await expect(page.getByText('图形未能显示，仍可展开数据表查看数值。')).toBeVisible();
  await page.getByText('资产趋势数据表',{exact:true}).press('Enter');
  await expect(page.getByRole('cell',{name:'-50.00'})).toBeVisible();
});

test('真实账本入站：新增资产和月收入后，折算图和收支流向图与实际保存记录一致', async ({page,request}) => {
  const member = (await (await request.post('/api/v1/members',{data:{name:'图表验收'+Date.now()}})).json()).data;
  const tree = (await (await request.get('/api/v1/categories?type=asset')).json()).data;
  const l1=tree.find((row:{children:{children:unknown[]}[]})=> row.children.some(c=>c.children.length)), l2=l1.children.find((row:{children:unknown[]})=>row.children.length);
  const name = '定期存款图表验收'+Date.now();
  const saved = await request.post('/api/v1/holdings',{data:{member_id:member.id,type:'asset',name,currency:'CNY',amount_original:'864.21',
    category_l1_id:l1.id,category_l2_id:l2.id,category_l3_id:l2.children[0].id}});
  expect(saved.ok()).toBeTruthy();
  const debtTree = (await (await request.get('/api/v1/categories?type=liability')).json()).data;
  const d1=debtTree.find((row:{children:{children:unknown[]}[]})=>row.children.some(c=>c.children.length)), d2=d1.children.find((row:{children:unknown[]})=>row.children.length);
  expect((await request.post('/api/v1/holdings',{data:{member_id:member.id,type:'liability',name:'待还账款',currency:'CNY',amount_original:'42',
    category_l1_id:d1.id,category_l2_id:d2.id,category_l3_id:d2.children[0].id}})).ok()).toBeTruthy();
  const cats = (await (await request.get('/api/v1/cashflows/categories')).json()).data;
  const incomeName = '工资图表验收'+Date.now();
  expect((await request.post('/api/v1/cashflows/items',{data:{member_id:member.id,category_id:cats.find((c:{direction:string})=>c.direction==='income').id,
    direction:'income',name:incomeName,currency:'CNY',amount_original:'1234.56',frequency_unit:'month'}})).ok()).toBeTruthy();
  await page.goto('/analytics?view=currency&currency=CNY');
  await page.getByText('资产构成数据表',{exact:true}).press('Enter');
  await expect(page.getByRole('table',{name:'资产构成',exact:true}).getByRole('row').filter({hasText:name})).toContainText('864.21');
  await page.getByRole('navigation',{name:'分析视图'}).getByRole('link',{name:'整体概览'}).click();
  await expect(page.locator('figure svg')).toHaveCount(2);
  await page.getByText('资产负债流向数据表',{exact:true}).press('Enter');
  await expect(page.getByRole('list',{name:'流向节点明细'})).toContainText('42.00');
  await page.getByRole('navigation',{name:'分析视图'}).getByRole('link',{name:'现金流'}).click();
  const flow = page.locator('figure').filter({hasText:'现金流结构数据表'});
  await expect(flow.locator('svg')).toBeVisible();
  await flow.locator('summary').press('Enter');
  await expect(flow.getByRole('row').filter({hasText:incomeName})).toContainText('1,234.56');
});

test('无效财务数列进入错误状态；重试后显示真实零和负数', async ({ page }) => {
  await chartData(page);
  let broken=true;
  await page.route('**/api/v1/analytics/trend?*',route => route.fulfill({json:{code:0,message:'ok',data:broken
    ? {...fixtures.trend as object,total_asset:[null,0,120]} : fixtures.trend}}));
  await page.goto('/analytics?view=overview');
  await expect(page.getByText('趋势数据加载失败：趋势日期与金额不匹配，请重新加载。')).toBeVisible({timeout:12000});
  await expect(page.getByText('资产趋势数据表',{exact:true})).toHaveCount(0);
  broken=false;
  await page.getByRole('button',{name:'重试未加载的图表'}).click();
  await page.getByText('资产趋势数据表',{exact:true}).press('Enter');
  await expect(page.getByRole('cell',{name:'-50.00'})).toBeVisible();
});
