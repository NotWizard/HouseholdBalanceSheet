import { settingsCopy } from '../../content/settingsCopy.ts';
import type { AIProvider, ProviderPayload } from '../../services/ai.ts';

export const AI_PROVIDER_PRESETS: Record<
  AIProvider['provider'],
  { url: string; protocol: AIProvider['protocol']; name: string; model: string }
> = {
  deepseek: {
    url: 'https://api.deepseek.com',
    protocol: 'responses',
    name: 'DeepSeek',
    model: 'deepseek-flash',
  },
  openai: {
    url: 'https://api.openai.com/v1',
    protocol: 'responses',
    name: 'OpenAI',
    model: '',
  },
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta',
    protocol: 'gemini',
    name: 'Google Gemini',
    model: '',
  },
  anthropic: {
    url: 'https://api.anthropic.com',
    protocol: 'anthropic',
    name: 'Anthropic',
    model: '',
  },
  custom: { url: '', protocol: 'responses', name: settingsCopy.customService, model: '' },
};

export const DEFAULT_PROVIDER_FORM: ProviderPayload = {
  name: AI_PROVIDER_PRESETS.deepseek.name,
  provider: 'deepseek',
  base_url: AI_PROVIDER_PRESETS.deepseek.url,
  protocol: AI_PROVIDER_PRESETS.deepseek.protocol,
  model: AI_PROVIDER_PRESETS.deepseek.model,
  allow_local_http: false,
  is_default: false,
};

export type AIProviderMode = 'empty' | 'create' | 'edit';

export function resolveNextPresetProvider(existing: AIProvider[]): AIProvider['provider'] {
  const providers = Object.keys(AI_PROVIDER_PRESETS) as AIProvider['provider'][];
  return providers.find((provider) => !existing.some((row) => row.provider === provider)) ?? 'deepseek';
}

export function applyProviderPreset(current: ProviderPayload, nextProvider: AIProvider['provider']): ProviderPayload {
  const preset = AI_PROVIDER_PRESETS[nextProvider];
  const name = current.name.trim();
  const usePresetName = !name || Object.values(AI_PROVIDER_PRESETS).some((item) => item.name === name);
  return {
    ...current,
    name: usePresetName ? preset.name : current.name,
    provider: nextProvider,
    base_url: preset.url,
    protocol: preset.protocol,
    model: preset.model,
  };
}

export function resolveModeAfterDelete(remaining: AIProvider[]): { mode: 'empty' | 'edit'; nextSelected: AIProvider | null } {
  const nextSelected = remaining.find((row) => row.is_default) ?? remaining[0] ?? null;
  return nextSelected ? { mode: 'edit', nextSelected } : { mode: 'empty', nextSelected: null };
}

export function canStartCreate(mode: AIProviderMode): boolean {
  return mode !== 'create';
}
