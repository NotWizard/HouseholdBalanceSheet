import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

// main.ts 无法在 node --test 中 import（模块级 Electron 副作用），
// 用源码级断言锁定关键接线（同 release-workflow 测试模式）。
const source = readFileSync(
  resolve(process.cwd(), 'desktop/src/main.ts'),
  'utf8'
);

test('后端 sidecar 输出同时落盘到 main.log', () => {
  // 打包态从 Finder 启动时 stdout/stderr 无人接收，后端日志必须写文件
  const wireBlock = source.match(/function wireBackendLogs[\s\S]*?\n}/);
  assert.ok(wireBlock, '应找到 wireBackendLogs 实现');
  assert.match(wireBlock[0], /fileLogger\?\.write\(/);
});

test('本地截图预览允许 blob 图像，但不放宽脚本来源', () => {
  assert.match(source, /img-src 'self' data: blob:/);
  assert.match(source, /script-src 'self'"/);
  assert.doesNotMatch(source, /script-src[^\n]*blob:/);
});

test('CSP 响应头只拦截本地文档与子框架', () => {
  const filter = source.match(/webRequest\.onHeadersReceived\(\s*(\{[^}]*\}),/);
  assert.ok(filter, '应向 onHeadersReceived 传入过滤器');
  assert.match(filter[1], /urls: \['http:\/\/127\.0\.0\.1:\*\/\*', 'http:\/\/localhost:\*\/\*', 'file:\/\/\*\/\*', 'data:\*'\]/);
  assert.match(filter[1], /types: \['mainFrame', 'subFrame'\]/);
});

test('应用启动完成后才延迟启动更新器，退出时取消等待', () => {
  const readyBlock = source.match(/app\.whenReady\(\)\.then\(async \(\) => \{[\s\S]*?\n  \}\);/);
  assert.ok(readyBlock, '应找到 whenReady handler');
  assert.match(readyBlock[0], /await bootstrap\(\);[\s\S]*?await delay\(5_000, undefined, \{ ref: false, signal: updateStartupAbort\.signal \}\);\s*await updateController\.start\(\)/);
  assert.equal(source.match(/updateController\.start\(\)/g)?.length, 1);
  assert.match(source, /app\.on\('before-quit', \(event\) => \{\s*updateStartupAbort\.abort\(\);\s*updateController\.stop\(\);/);
});

test('before-quit 走 stopAndWaitForExit 而不是裸的 unref SIGKILL 兜底', () => {
  const quitBlock = source.match(/app\.on\('before-quit'[\s\S]*?\n\}\);/);
  assert.ok(quitBlock, '应找到 before-quit handler');
  assert.match(quitBlock[0], /stopAndWaitForExit/);
  assert.match(quitBlock[0], /preventDefault/);
});
