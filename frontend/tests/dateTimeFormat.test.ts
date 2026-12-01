import assert from 'node:assert/strict';
import test from 'node:test';
import { businessDate, formatUtcDateTime } from '../src/utils/format.ts';

test('UTC 无后缀、Z 后缀及带偏移时间显示一致，不重复附加时区', () => {
  const expected = new Date('2026-10-18T08:00:00Z').toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' });
  for (const value of ['2026-10-18T08:00:00', '2026-10-18T08:00:00Z', '2026-10-18T16:00:00+08:00']) {
    assert.equal(formatUtcDateTime(value, 'Asia/Shanghai'), expected);
  }
});

test('以账本时区而非设备时区确定日期，未知时区和无效记录不伪造值', () => {
  const instant = new Date('2026-11-29T16:01:00Z');
  assert.equal(businessDate('Asia/Shanghai', instant), '2026-11-30');
  assert.equal(businessDate('America/Los_Angeles', instant), '2026-11-29');
  assert.equal(formatUtcDateTime('invalid', 'Asia/Shanghai'), '—');
  assert.equal(formatUtcDateTime(instant.toISOString()), '—');
});
