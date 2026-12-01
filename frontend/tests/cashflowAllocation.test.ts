import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import * as copy from '../src/content/analytics.ts';
import * as format from '../src/utils/format.ts';
import * as colors from '../src/lib/financialColors.ts';

// Exercise the actual JSX without adding a DOM/test dependency.
const require = createRequire(import.meta.url);
const module = { exports: {} as { CashflowAllocation: (props: { data: { income: string; expense: string; base_currency: string; grain: string } }) => ReturnType<typeof createElement> } };
const source = readFileSync(resolve(process.cwd(), 'src/components/cashflow/CashflowAllocation.tsx'), 'utf8');
new Function('require', 'module', 'exports', ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)((name: string) => name === '../../content/analytics.ts' ? copy : name === '../../utils/format' ? format : name === '../../lib/financialColors' ? colors : require(name), module, module.exports);

function render(income: string, expense: string, grain = 'month') {
  return renderToStaticMarkup(createElement(module.exports.CashflowAllocation, {
    data: { income, expense, grain, base_currency: 'CNY' },
  }));
}

test('income allocation preserves amounts, proportions and readable text outside the strip', () => {
  const html = render('65300', '27216.6666666667');
  for (const text of ['¥65,300.00', '¥27,216.67', '¥38,083.33', '41.7%', '58.3%', '预计收入', '预计支出', '预计结余']) assert.ok(html.includes(text), text);
  assert.match(html, /aria-label="预计收支分配"/);
  assert.match(html, /<dl/);
  const widths = [...html.matchAll(/width:([\d.]+)%/g)].map((match) => Number(match[1]));
  assert.equal(widths.length, 2);
  assert.equal(widths.reduce((sum, width) => sum + width, 0), 100);
  for (const [income, expense] of [['100', '0'], ['100', '100'], ['1000000', '0.01']]) {
    assert.doesNotMatch(render(income, expense), /NaN|Infinity|预计缺口|width:-/);
  }
  const rounded = render('800', '410');
  assert.ok(rounded.includes('51.3%') && rounded.includes('48.7%'), 'Rounded shares still total 100%');
});

test('deficits use expense coverage and a positive shortfall, never negative surplus shares', () => {
  const html = render('1000', '1500', 'week');
  for (const text of ['收入覆盖', '预计缺口', '¥500.00', '周均', '/ 周', '以预计支出为总长度']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /预计结余|width:-/);
  assert.ok(html.includes(colors.CASHFLOW_COLORS.income) && html.includes(colors.CASHFLOW_COLORS.deficit));
  const zeroIncome = render('0', '1500');
  assert.ok(zeroIncome.includes('¥1,500.00'));
  assert.match(zeroIncome, /width:0%/);
  assert.match(zeroIncome, /width:100%/);
  assert.doesNotMatch(zeroIncome, /NaN|Infinity/);
});

test('empty data is explicitly empty, without a fabricated full allocation', () => {
  assert.match(render('0', '0'), /暂无可分配的预计收入或支出/);
  assert.doesNotMatch(render('0', '0'), /width:|NaN|Infinity/);
});
