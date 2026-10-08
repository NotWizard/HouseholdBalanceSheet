import assert from 'node:assert/strict';
import test from 'node:test';
import { importConsentKey } from '../src/components/import/importConsent.ts';

test('导入授权绑定接收配置、模型、领域与成员，不随默认服务变化复用', () => {
  const provider = { id: 'one', secret_scope: 'original', model: 'model-a' };
  const key = importConsentKey(provider, 'assets', [1, 2]);
  assert.equal(key, importConsentKey(provider, 'assets', [2, 1]));
  for (const changed of [
    { ...provider, id: 'two' },
    { ...provider, secret_scope: 'changed' },
    { ...provider, model: 'model-b' },
  ])
    assert.notEqual(key, importConsentKey(changed, 'assets', [1, 2]));
  assert.notEqual(key, importConsentKey(provider, 'cashflow', [1, 2]));
  assert.notEqual(key, importConsentKey(provider, 'assets', [1, 2, 3]));
  assert.equal(importConsentKey(undefined, 'assets', [1]), '');
});
