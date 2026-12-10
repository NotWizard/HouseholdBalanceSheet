import assert from 'node:assert/strict';
import test from 'node:test';

import {
  AI_PROVIDER_PRESETS,
  DEFAULT_PROVIDER_FORM,
  applyProviderPreset,
  canStartCreate,
  resolveModeAfterDelete,
  resolveNextPresetProvider,
} from '../src/components/settings/aiProviderState.ts';
import type { AIProvider } from '../src/services/ai.ts';

function savedProvider(provider: AIProvider['provider'], isDefault = false): AIProvider {
  return {
    ...DEFAULT_PROVIDER_FORM,
    id: provider,
    provider,
    is_default: isDefault,
    text_verified: false,
    image_verified: false,
    secret_scope: 'test-scope',
  };
}

test('新增使用第一个尚未配置的预设，而不是根据保存顺序选择', () => {
  const existing = ['deepseek', 'openai', 'gemini', 'anthropic', 'custom'] as const;
  for (const [index, provider] of existing.entries()) {
    assert.equal(resolveNextPresetProvider(existing.slice(0, index).reverse().map((item) => savedProvider(item))), provider);
  }
  assert.equal(resolveNextPresetProvider([savedProvider('gemini'), savedProvider('deepseek')]), 'openai');
});

test('五种预设均已配置时回退到 DeepSeek', () => {
  const existing = [savedProvider('deepseek'), savedProvider('openai'), savedProvider('gemini'), savedProvider('anthropic'), savedProvider('custom')];
  assert.equal(resolveNextPresetProvider(existing), 'deepseek');
});

test('切换预设更新 Provider、地址、协议和模型', () => {
  const gemini = applyProviderPreset(DEFAULT_PROVIDER_FORM, 'gemini');
  assert.deepEqual(gemini, {
    name: 'Google Gemini',
    provider: 'gemini',
    protocol: 'gemini',
    base_url: 'https://generativelanguage.googleapis.com/v1beta',
    model: '',
    allow_local_http: false,
    is_default: false,
  });
  assert.deepEqual(applyProviderPreset({ ...gemini, model: 'old-model' }, 'deepseek'), DEFAULT_PROVIDER_FORM);
});

test('切换预设同步空白名称和任意内置预设名称', () => {
  for (const name of ['', '   ', ...Object.values(AI_PROVIDER_PRESETS).map((preset) => ` ${preset.name} `)]) {
    assert.equal(applyProviderPreset({ ...DEFAULT_PROVIDER_FORM, name }, 'anthropic').name, 'Anthropic');
  }
});

test('切换预设保留自定义名称和配置开关，不修改输入对象', () => {
  const current = { ...DEFAULT_PROVIDER_FORM, name: ' 家庭截图识别 ', allow_local_http: true, is_default: true };
  const original = { ...current };
  const next = applyProviderPreset(current, 'openai');
  assert.equal(next.name, current.name);
  assert.equal(next.base_url, 'https://api.openai.com/v1');
  assert.equal(next.allow_local_http, true);
  assert.equal(next.is_default, true);
  assert.deepEqual(current, original);
});

test('只允许从空态或编辑态开启新增', () => {
  assert.equal(canStartCreate('empty'), true);
  assert.equal(canStartCreate('edit'), true);
  assert.equal(canStartCreate('create'), false);
});

test('删除后优先编辑默认服务，无默认时编辑第一项', () => {
  const first = savedProvider('deepseek');
  const other = savedProvider('openai');
  const preferred = savedProvider('gemini', true);
  assert.deepEqual(resolveModeAfterDelete([first, other, preferred]), { mode: 'edit', nextSelected: preferred });
  assert.deepEqual(resolveModeAfterDelete([first, other]), { mode: 'edit', nextSelected: first });
});

test('删除最后一项后回到空态', () => {
  assert.deepEqual(resolveModeAfterDelete([]), { mode: 'empty', nextSelected: null });
});
