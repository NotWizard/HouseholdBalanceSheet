import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const FRONTEND_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readFrontendFile(relativePath: string): string {
  return readFileSync(resolve(FRONTEND_ROOT, relativePath), 'utf8');
}

function findTypeBlock(source: string, typeName: string): string {
  const match = source.match(
    new RegExp(`export type ${typeName} = \\{([\\s\\S]*?)\\};`, 'm')
  );
  assert.ok(match, `未找到类型定义: ${typeName}`);
  return match[1] ?? '';
}

test('设置更新 payload 不再包含 timezone 字段', () => {
  const typesSource = readFrontendFile('src/types/index.ts');
  const block = findTypeBlock(typesSource, 'SettingsUpdatePayload');

  assert.match(block, /base_currency:/);
  assert.match(block, /rebalance_threshold_pct:/);
  assert.doesNotMatch(block, /timezone:/);
});

test('设置页应将 timezone 作为服务端业务时区只读展示，并避免提交 timezone', () => {
  const source = readFrontendFile('src/pages/SettingsPage.tsx');

  assert.match(source, /settingsQuery\.data\?\.timezone/);
  assert.match(source, /settingsCopy.timezone\}/);
  assert.match(source, /settingsCopy.timezoneHelp/);
  assert.doesNotMatch(source, /mutation\.mutate\([\s\S]*timezone:/);
});

test('设置页在 settings 请求失败时应保留最近一次成功数据，并在缺少服务端值时回退本机时区', () => {
  const source = readFrontendFile('src/pages/SettingsPage.tsx');

  assert.match(source, /settingsQuery\.isError/);
  assert.match(source, /Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone\s*\|\|\s*'UTC'/);
  assert.match(source, /settingsCopy.fallbackZone\(browserTimezone\)/);
  assert.match(source, /settingsCopy.cached\(settingsErrorMessage\)/);
  assert.match(source, /if\s*\(\s*!settingsQuery\.data\s*\)/);
  assert.match(source, /disabled=\{mutation\.isPending \|\| settingsQuery\.isLoading \|\| !settingsQuery\.data\}/);
  assert.doesNotMatch(source, /if\s*\(\s*settingsQuery\.isError\s*\|\|\s*!settingsQuery\.data\s*\)/);
});

test('总览页与分析页需要对 query error 做明确展示', () => {
  const overviewSource = readFrontendFile('src/pages/OverviewPage.tsx');
  const analyticsSource = readFrontendFile('src/pages/AnalyticsPage.tsx');

  assert.match(overviewSource, /isError/);
  assert.match(analyticsSource, /isError/);
});

test('总览页关键 query 应只在无缓存数据时降级为错误态', () => {
  const source = readFrontendFile('src/pages/OverviewPage.tsx');

  assert.match(source, /trendQuery\.isError\s*&&\s*!trendQuery\.data/);
  assert.match(source, /holdingsQuery\.isError\s*&&\s*!holdingsQuery\.data/);
  assert.match(source, /settingsQuery\.isError\s*&&\s*!settingsQuery\.data/);
  assert.match(source, /rebalanceQuery\.isError\s*&&\s*!rebalanceQuery\.data/);
  assert.match(source, /analysisCopy\.cachedFailure/);
  assert.doesNotMatch(source, /const criticalQueriesFailed = trendQuery\.isError \|\| holdingsQuery\.isError \|\| settingsQuery\.isError/);
});

test('成员页请求失败时应保留旧列表，仅在无数据时显示替代错误行', () => {
  const source = readFrontendFile('src/pages/MembersPage.tsx');

  assert.match(source, /membersQuery\.isError/);
  assert.match(source, /membersUnavailable \? membersCopy.loadFailed/);
  assert.match(source, /membersQuery\.isError\s*&&\s*!membersQuery\.data/);
  assert.match(source, /membersCopy.cached\(membersErrorMessage\)/);
  assert.match(source, /!membersQuery\.isError\s*&&\s*\(membersQuery\.data \?\? \[\]\)\.length === 0/);
});

test('分析页时间区间筛选需要作用于桑基图与再平衡请求', () => {
  const analyticsSource = readFrontendFile('src/pages/AnalyticsPage.tsx');

  assert.match(analyticsSource, /queryKey:\s*queryKeys\.sankey\.range\(analyticsDateRange\)/);
  assert.match(analyticsSource, /queryKey:\s*queryKeys\.rebalance\.range\(analyticsDateRange\)/);
});

test('桑基图应保留服务端层级顺序，避免自动布局拆散同一父分类的子项', () => {
  const source = readFrontendFile('src/components/charts/chartOptions.ts');

  assert.match(source, /layoutIterations:\s*0/);
});

test('分析页应提供时间边界查询能力，并在 store 中以空区间作为初始状态', () => {
  const analyticsServiceSource = readFrontendFile('src/services/analytics.ts');
  const uiStoreSource = readFrontendFile('src/store/uiStore.ts');

  assert.match(analyticsServiceSource, /export type AnalyticsDateBounds = \{/);
  assert.match(analyticsServiceSource, /fetchAnalyticsDateBounds/);
  assert.match(analyticsServiceSource, /\/analytics\/date-bounds/);

  assert.match(uiStoreSource, /analyticsDateRangeInitialized:\s*boolean/);
  assert.match(uiStoreSource, /startDate:\s*''/);
  assert.match(uiStoreSource, /endDate:\s*''/);
});

test('导入页提交按钮必须依赖预检结果，并提供错误明细下载入口', () => {
  const importSource = readFrontendFile('src/pages/ImportPage.tsx');
  const importsService = readFrontendFile('src/services/imports.ts');

  assert.match(importSource, /disabled=\{\s*!file\s*\|\|\s*!preview\s*\|\|/);
  assert.match(importSource, /downloadImportErrors/);
  assert.match(importsService, /downloadImportErrors/);
  assert.match(importsService, /\/imports\/\$\{importId\}\/errors/);
});

test('折算金额展示应按真实基准币，而不是默认 CNY', () => {
  const overviewSource = readFrontendFile('src/pages/OverviewPage.tsx');

  assert.match(overviewSource, /const baseCurrency = settingsQuery\.data\?\.base_currency/);
  assert.match(overviewSource, /formatCurrency\(latest\.netAsset,\s*baseCurrency/);
  assert.match(overviewSource, /formatCurrency\(latest\.totalAsset,\s*baseCurrency/);
  assert.match(overviewSource, /formatCurrency\(latest\.totalLiability,\s*baseCurrency/);
});

test('再平衡结果应提供金额、参与池摘要和可修正的无效配置状态', () => {
  const analyticsServiceSource = readFrontendFile('src/services/analytics.ts');
  const overviewSource = readFrontendFile('src/pages/OverviewPage.tsx');
  const analyticsPageSource = readFrontendFile('src/pages/AnalyticsPage.tsx');
  const riskSource = readFrontendFile('src/components/analytics/RiskAnalyticsSection.tsx');
  const entryFormSource = readFrontendFile('src/components/entry/EntryHoldingFormDialog.tsx');

  const itemBlock = findTypeBlock(analyticsServiceSource, 'RebalanceItem');
  assert.match(itemBlock, /current_amount:\s*number/);
  assert.match(itemBlock, /target_amount:\s*number/);
  assert.match(itemBlock, /adjustment_amount:\s*number/);
  assert.match(itemBlock, /member_name:\s*string/);

  const dataBlock = findTypeBlock(analyticsServiceSource, 'RebalanceData');
  assert.match(dataBlock, /valid:\s*boolean/);
  assert.match(dataBlock, /participating_amount:\s*number/);
  assert.match(dataBlock, /excluded_amount:\s*number/);
  assert.match(dataBlock, /allocations:\s*RebalanceAllocation\[\]/);
  assert.match(dataBlock, /items:\s*RebalanceItem\[\]/);

  assert.match(overviewSource, /analysisCopy\.participating/);
  assert.match(overviewSource, /analysisCopy\.buyAdvice/);
  assert.match(overviewSource, /analysisCopy\.sellAdvice/);
  assert.match(overviewSource, /analysisCopy\.currentAmount/);
  assert.match(overviewSource, /analysisCopy\.targetAmount/);
  assert.match(overviewSource, /analysisCopy\.navigateEntry/);
  assert.match(overviewSource, /<Link[^>]*to="\/entry"/);

  assert.match(analyticsPageSource, /baseCurrency=\{settingsQuery\.data\?\.base_currency \?\? 'CNY'\}/);
  assert.match(riskSource, /analysisCopy\.advice/);
  assert.match(riskSource, /analysisCopy\.currentAmount/);
  assert.match(riskSource, /analysisCopy\.targetAmount/);
  assert.match(riskSource, /analysisCopy\.targetShare/);
  assert.match(riskSource, /analysisCopy\.currentShare/);
  assert.match(entryFormSource, /entryCopy.targetCaption/);
  assert.match(readFrontendFile('src/content/entryCopy.ts'), /填写 0% 或留空表示该资产不参与再平衡计算/);
});

test('总览页会全量展示所有超过阈值的再平衡提醒', () => {
  const overviewSource = readFrontendFile('src/pages/OverviewPage.tsx');

  assert.doesNotMatch(overviewSource, /rebalanceQuery\.data\.items\.slice/);
  assert.match(overviewSource, /rebalanceQuery\.data\.items\.map/);
});

test('设置页会在全局设置之后、数据迁移之前展示桌面更新卡片', () => {
  const settingsSource = readFrontendFile('src/pages/SettingsPage.tsx');
  const updateCardSource = readFrontendFile(
    'src/components/settings/DesktopUpdateSettingsCard.tsx'
  );
  const updateCardIndex = settingsSource.indexOf('<DesktopUpdateSettingsCard');
  const migrationCardIndex = settingsSource.indexOf('{settingsCopy.migration}');

  assert.match(
    settingsSource,
    /import \{ DesktopUpdateSettingsCard \} from '\.\.\/components\/settings\/DesktopUpdateSettingsCard'/
  );
  assert.ok(updateCardIndex >= 0, '设置页应渲染桌面更新卡片');
  assert.ok(
    updateCardIndex < migrationCardIndex,
    '桌面更新卡片应位于数据迁移卡片之前'
  );
  assert.match(
    updateCardSource,
    /if\s*\(\s*!isDesktopRuntime\(\)\s*\)\s*\{\s*return null;/
  );
  assert.match(updateCardSource, /shouldReuseRecentUpdateCheck/);
  assert.match(updateCardSource, /target="_blank"/);
});
