import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildPresetOptions,
  buildRangeSummary,
} from '../src/components/analytics/analyticsDateRangePickerState.ts';

const FRONTEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readFrontendFile(relativePath: string): string {
  return readFileSync(resolve(FRONTEND_ROOT, relativePath), 'utf8');
}

test('分析看板时间区间摘要与快捷范围会按行为生成', () => {
  assert.equal(
    buildRangeSummary('2025-01-01', '2025-12-31', '2025-01-01', '2025-12-31'),
    '全部时间'
  );
  assert.equal(
    buildRangeSummary('2025-03-15', '2025-03-15', '2025-01-01', '2025-12-31'),
    '单日视图'
  );
  assert.equal(
    buildRangeSummary('2025-03-01', '2025-03-10', '2025-01-01', '2025-12-31'),
    '已选 10 天'
  );

  const presets = buildPresetOptions('2025-01-01', '2025-12-31');
  assert.deepEqual(
    presets.map((item) => item.id),
    ['last3Months', 'last6Months', 'last1Year']
  );
  assert.deepEqual(
    presets.map((item) => item.label),
    ['近3个月', '近6个月', '近1年']
  );
});

test('分析看板应将标题与筛选区放在同一行，并让 tab 卡片只保留视图切换', () => {
  const analyticsPageSource = readFrontendFile('src/pages/AnalyticsPage.tsx');

  assert.match(analyticsPageSource, /<PageHeader title=\{analysisCopy\.page\}/);
  assert.match(analyticsPageSource, /<AnalyticsDateRangePicker/);
  assert.match(analyticsPageSource, /<nav aria-label=\{analysisCopy\.viewNav\}/);
  assert.match(analyticsPageSource, /aria-current=\{analyticsView === item.value/);
});

test('账本日期不受浏览器 DST 周末影响；快捷范围收敛至月末和账本边界', () => {
  assert.equal(buildRangeSummary('2026-03-07', '2026-03-09', '', ''), '已选 3 天');
  assert.equal(buildRangeSummary('2026-02-30', '2026-03-09', '', ''), '暂未设置');
  assert.equal(buildRangeSummary('2026-03-10', '2026-03-09', '', ''), '暂未设置');
  assert.deepEqual(buildPresetOptions('2023-06-01', '2024-05-31').map(item => item.startDate),
    ['2024-02-29', '2023-11-30', '2023-06-01']);
  assert.deepEqual(buildPresetOptions('2024-05-30', '2024-02-30'), []);
});
