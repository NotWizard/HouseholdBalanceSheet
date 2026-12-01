import assert from 'node:assert/strict';
import test from 'node:test';

import type { CurrencySummary } from '../src/services/analytics.ts';

const currencySummaries: CurrencySummary[] = [
  {
    currency: 'USD',
    total_asset: 1200,
    total_liability: 100,
    net_asset: 1100,
    total_asset_base: 8600,
    total_liability_base: 700,
    net_asset_base: 7900,
    asset_count: 2,
    liability_count: 1,
  },
  {
    currency: 'EUR',
    total_asset: 800,
    total_liability: 0,
    net_asset: 800,
    total_asset_base: 6200,
    total_liability_base: 0,
    net_asset_base: 6200,
    asset_count: 1,
    liability_count: 0,
  },
];

test('resolveAnalyticsDateRange 会在未初始化时回退到后端 date bounds', async () => {
  const { resolveAnalyticsDateRange } = await import('../src/components/analytics/analyticsPageState.ts');

  assert.deepEqual(
    resolveAnalyticsDateRange({
      storedRange: { startDate: '', endDate: '' },
      initialized: false,
      bounds: { start_date: '2025-01-01', end_date: '2025-03-31' },
    }),
    { startDate: '2025-01-01', endDate: '2025-03-31' }
  );

  assert.deepEqual(
    resolveAnalyticsDateRange({
      storedRange: { startDate: '2025-02-01', endDate: '2025-02-28' },
      initialized: true,
      bounds: { start_date: '2025-01-01', end_date: '2025-03-31' },
    }),
    { startDate: '2025-02-01', endDate: '2025-02-28' }
  );
});

test('持久日期超出当前账本历史时收敛到有效范围，保留仍有效的用户选择', async () => {
  const { resolveAnalyticsDateRange } = await import('../src/components/analytics/analyticsPageState.ts');
  const bounds = { start_date: '2026-08-27', end_date: '2026-10-25' };
  for (const storedRange of [
    { startDate: '2026-06-28', endDate: '2026-07-03' },
    { startDate: '2027-01-01', endDate: '2027-02-01' },
    { startDate: '', endDate: '' },
    { startDate: '2026-10-20', endDate: '2026-09-01' },
  ]) {
    assert.deepEqual(resolveAnalyticsDateRange({ storedRange, initialized: true, bounds }),
      { startDate: bounds.start_date, endDate: bounds.end_date });
  }
  assert.deepEqual(resolveAnalyticsDateRange({ initialized: true, bounds,
    storedRange: { startDate: '2026-08-20', endDate: '2026-10-18' } }),
    { startDate: '2026-08-27', endDate: '2026-10-18' });
  const storedRange = { startDate: '2026-09-01', endDate: '2026-10-30' };
  assert.deepEqual(resolveAnalyticsDateRange({ initialized: true, bounds, storedRange }),
    { startDate: '2026-09-01', endDate: '2026-10-25' });
  assert.deepEqual(resolveAnalyticsDateRange({ initialized: true, storedRange }), storedRange);
});

test('resolveNextSelectedCurrency 会在币种视图下保持合法选择，否则回退到首个币种', async () => {
  const { resolveNextSelectedCurrency } = await import('../src/components/analytics/analyticsPageState.ts');

  assert.equal(
    resolveNextSelectedCurrency({
      analyticsView: 'currency',
      currencySummaries,
      selectedCurrency: 'EUR',
    }),
    'EUR'
  );

  assert.equal(
    resolveNextSelectedCurrency({
      analyticsView: 'currency',
      currencySummaries,
      selectedCurrency: '',
    }),
    'USD'
  );

  assert.equal(
    resolveNextSelectedCurrency({
      analyticsView: 'currency',
      currencySummaries: [],
      selectedCurrency: 'USD',
    }),
    ''
  );

  assert.equal(
    resolveNextSelectedCurrency({
      analyticsView: 'overview',
      currencySummaries,
      selectedCurrency: 'USD',
    }),
    'USD'
  );
});

test('shouldLoadSettingsForView：需用基准币的分析视图加载 settings', async () => {
  const { shouldLoadSettingsForView } = await import(
    '../src/components/analytics/analyticsPageState.ts'
  );

  // risk 视图要展示再平衡金额的基准币符号，不加载会错标为默认 CNY
  assert.equal(shouldLoadSettingsForView('risk'), true);
  assert.equal(shouldLoadSettingsForView('currency'), true);
  assert.equal(shouldLoadSettingsForView('overview'), true);
  assert.equal(shouldLoadSettingsForView('cashflow'), false);
});
