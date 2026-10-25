import assert from 'node:assert/strict';
import test from 'node:test';
import { formatUtcDateTime } from '../src/utils/format.ts';

test('UTC 无后缀、Z 后缀及带偏移时间显示一致，不重复附加时区', () => {
  const expected = new Date('2026-10-18T08:00:00Z').toLocaleString('zh-CN');
  for (const value of ['2026-10-18T08:00:00', '2026-10-18T08:00:00Z', '2026-10-18T16:00:00+08:00']) {
    assert.equal(formatUtcDateTime(value), expected);
  }
});
