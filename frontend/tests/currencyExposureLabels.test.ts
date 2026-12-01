import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import * as format from '../src/utils/format.ts';
import * as escape from '../src/utils/escapeHtml.ts';
import * as layout from '../src/components/charts/chartOptionLayout.ts';
import * as copy from '../src/content/analytics.ts';
import * as colors from '../src/lib/financialColors.ts';

const module = { exports: {} as Record<string, Function> };
new Function('require', 'exports', ts.transpileModule(
  readFileSync(resolve(process.cwd(), 'src/components/charts/chartOptions.ts'), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText)((name: string) => ({ '../../content/analytics.ts': copy, '../../utils/format': format, '../../utils/escapeHtml': escape, './chartOptionLayout': layout, '../../lib/financialColors': colors })[name], module.exports);

test('币种对比的三组柱顶金额常显，零值保留、负净资产标在柱底，提示保留完整金额', () => {
  const option = module.exports.buildCurrencyExposureChartOption([
    { currency: 'CNY', total_asset_base: 653000, total_liability_base: 0, net_asset_base: 653000 },
    { currency: 'USD', total_asset_base: 1000, total_liability_base: 1500, net_asset_base: -500 },
  ], 'CNY');
  assert.deepEqual(option.legend.data, ['资产', '负债', '净资产']);
  assert.equal(option.legend.left, 8, 'Legend remains in the initially visible part of a narrow scrolling chart');
  for (const series of option.series) {
    assert.equal(series.label.show, true);
    assert.equal(series.label.position, 'top');
    assert.equal(series.label.formatter({ value: 653000 }), '65.3万');
    assert.equal(series.label.formatter({ value: 0 }), '0');
  }
  assert.equal(option.series[2].data[1].value, -500);
  assert.equal(option.series[2].data[1].label.position, 'bottom');
  assert.match(option.tooltip.formatter([{ seriesName: '资产', value: 653000.12, axisValue: 'CNY' }]), /653,000.12/);
  assert.deepEqual(option.series.map((series: { itemStyle: { color: string } }) => series.itemStyle.color),
    [colors.FINANCIAL_COLORS.asset, colors.FINANCIAL_COLORS.liability, colors.FINANCIAL_COLORS.netAsset]);
});

test('资产趋势仅堆积净资产与负债，总资产为合计边界；图例、标记与线条同色', () => {
  const option = module.exports.buildTrendChartOption({dates:['一','二'],totalAsset:[100,150],totalLiability:[40,50],netAsset:[60,100]});
  const byName = Object.fromEntries(option.series.map((series: { name: string }) => [series.name,series]));
  assert.equal(byName['净资产'].stack, byName['总负债'].stack);
  assert.equal(byName['总资产'].stack, undefined);
  assert.equal(byName['总资产'].areaStyle, undefined);
  assert.equal(option.legend.selectedMode, false);
  for (const [name, color] of Object.entries({'总资产':colors.FINANCIAL_COLORS.asset,'总负债':colors.FINANCIAL_COLORS.liability,'净资产':colors.FINANCIAL_COLORS.netAsset})) {
    assert.equal(byName[name].lineStyle.color, color);
    assert.equal(byName[name].itemStyle.color, color);
  }
  assert.deepEqual(byName['总资产'].data, byName['净资产'].data.map((value: number,index: number)=>value+byName['总负债'].data[index]));
  const negative = module.exports.buildTrendChartOption({dates:['一'],totalAsset:[100],totalLiability:[150],netAsset:[-50]});
  assert.ok(negative.series.every((series: { stack?: string; areaStyle?: object }) => !series.stack && !series.areaStyle));
  assert.deepEqual(negative.series.find((series: { name: string }) => series.name==='净资产').data,[-50]);
});

test('资产和负债圆环采用各自色系，不再共用默认绿黄配色', () => {
  for (const [type,palette] of [['asset',colors.ASSET_COLORS],['liability',colors.LIABILITY_COLORS]] as const) {
    const option = module.exports.buildCurrencyBreakdownChartOption('CNY',[{type,name:'条目',amount_original:100,share_pct:100}],'空');
    assert.equal(option.series[0].data[0].itemStyle.color,palette[0]);
  }
});
