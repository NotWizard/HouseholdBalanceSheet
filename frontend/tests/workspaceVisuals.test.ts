import assert from 'node:assert/strict';
import test from 'node:test';
import { splitFormattedAmount } from '../src/components/ui/formattedAmountParts.ts';
import { memberColor } from '../src/lib/memberColors.ts';

test('成员身份色按 ID 固定，包含六组可区分的点色和对应浅深底色', () => {
  const ids = [1, 2, 3, 4, 5, 6];
  const colors = ids.map(memberColor);
  assert.equal(new Set(colors.map(color => color.name)).size, 6);
  assert.deepEqual(ids.slice().reverse().map(memberColor).reverse(), colors);
  assert.equal(memberColor(8), memberColor(2));
  assert.equal(memberColor(-1), memberColor(5));
  for (const color of colors) {
    assert.match(color.dot, /dark:bg-/);
    assert.match(color.tint, /dark:bg-/);
  }
});

test('金额拆分保持符号、千分位、负号、小数和币种后缀', () => {
  assert.deepEqual(splitFormattedAmount('¥2,793,800.00'), {
    prefix: '¥', integer: '2,793,800', fraction: '.00', suffix: '',
  });
  assert.deepEqual(splitFormattedAmount('-HK$12,400.50'), {
    prefix: '-HK$', integer: '12,400', fraction: '.50', suffix: '',
  });
  assert.deepEqual(splitFormattedAmount('USDT 1,019.125'), {
    prefix: 'USDT ', integer: '1,019', fraction: '.125', suffix: '',
  });
  assert.deepEqual(splitFormattedAmount('25.5%'), {
    prefix: '', integer: '25', fraction: '.5', suffix: '%',
  });
});

test('金额缺失占位与零值可无损回读', () => {
  for (const value of ['—', '0', '$0.00', 'JPY 0', '12,000 CNY', '$1\u202f250.4']) {
    const { prefix, integer, fraction, suffix } = splitFormattedAmount(value);
    assert.equal(prefix + integer + fraction + suffix, value);
  }
});
