import assert from 'node:assert/strict';
import test from 'node:test';

test('启动页会渲染品牌化的等待界面和分步提示', async () => {
  const startupPageModule = await import('../src/startup-page.ts');

  const html = startupPageModule.createLoadingPage();

  assert.match(html, /家底儿/);
  assert.match(html, /HomeFolio/);
  assert.match(html, /正在连接本地服务/);
  assert.match(html, /载入资产数据/);
  assert.match(html, /准备桌面工作台/);
  assert.match(html, /linear-gradient/);
  assert.match(html, /<svg/);
});

test('错误页会提示先重试，再在必要时查看系统设置', async () => {
  const startupPageModule = await import('../src/startup-page.ts');

  const html = startupPageModule.createErrorPage('后端健康检查超时');

  assert.match(html, /应用启动失败/);
  assert.match(html, /后端健康检查超时/);
  assert.match(html, /重新尝试启动/);
  assert.match(html, /应用内重试/);
  assert.match(html, /系统设置/);
  assert.match(html, /window\.__HBS_DESKTOP__\?\.bootstrap\?\.retry/);
});

test('错误页会提供一键打开日志目录按钮', async () => {
  const startupPageModule = await import('../src/startup-page.ts');

  const html = startupPageModule.createErrorPage('后端健康检查超时');

  assert.match(html, /打开日志目录/);
  assert.match(html, /data-open-logs-dir/);
  assert.match(html, /window\.__HBS_DESKTOP__\?\.bootstrap\?\.openLogsDir/);
});
