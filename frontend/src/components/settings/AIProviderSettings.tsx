import { settingsCopy } from '../../content/settingsCopy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import {
  aiKeyStatus,
  deleteAIProvider,
  discoverAIModels,
  fetchAIProviders,
  saveAIKey,
  saveAIProvider,
  testAIProvider,
  type AIProvider,
  type ProviderPayload,
} from '../../services/ai';
import { formatError } from '../../utils/formatError';

const presets: Record<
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
const initial: ProviderPayload = {
  name: 'DeepSeek',
  provider: 'deepseek',
  base_url: presets.deepseek.url,
  protocol: 'responses',
  model: 'deepseek-flash',
  allow_local_http: false,
  is_default: false,
};
function toPayload(row: AIProvider): ProviderPayload {
  return {
    name: row.name,
    provider: row.provider,
    protocol: row.protocol,
    base_url: row.base_url,
    model: row.model,
    allow_local_http: row.allow_local_http,
    is_default: row.is_default,
  };
}
export function AIProviderSettings() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['ai-providers'],
    queryFn: fetchAIProviders,
  });
  const [selected, setSelected] = useState<string | null>(null),
    [form, setForm] = useState<ProviderPayload>(initial),
    [key, setKey] = useState('');
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [models, setModels] = useState<
      { id: string; name: string; input_modalities: string[] }[]
    >([]);
  const [keyInfo, setKeyInfo] = useState<{
    configured: boolean;
    storage: string;
  }>({ configured: false, storage: 'none' });
  const initialized = useRef(false);
  const selectionVersion = useRef(0);
  const choose = useCallback((row: AIProvider) => {
    const version = ++selectionVersion.current;
    setSelected(row.id);
    setForm(toPayload(row));
    setKey('');
    setModels([]);
    setError('');
    setMessage('');
    setKeyInfo({ configured: false, storage: 'none' });
    void aiKeyStatus(row)
      .then((info) => { if (version === selectionVersion.current) setKeyInfo(info); })
      .catch((e) => { if (version === selectionVersion.current) setError(formatError(e)); });
  }, []);
  useEffect(() => {
    if (!initialized.current && query.data) {
      initialized.current = true;
      const row = query.data.find((row) => row.is_default) ?? query.data[0];
      if (row) choose(row);
    }
  }, [query.data, choose]);
  const saved = query.data?.find((row) => row.id === selected);
  const sameEndpoint = !!saved && form.provider === saved.provider && form.protocol === saved.protocol && form.base_url === saved.base_url;
  const clearEndpointDrafts = () => {
    setKey('');
    setModels([]);
    setMessage('');
    setError('');
  };
  const clearFeedback = () => { setError(''); setMessage(''); };
  const updateCache = (row: AIProvider) =>
    client.setQueryData<AIProvider[]>(['ai-providers'], (old) => [
      ...(old ?? []).filter((item) => item.id !== row.id),
      row,
    ]);
  const save = useMutation({
    onMutate: clearFeedback,
    mutationFn: async () => {
      ++selectionVersion.current;
      const row = await saveAIProvider(
        { ...form, model: form.model.trim() || '__select_model__' },
        selected ?? undefined,
      );
      updateCache(row);
      setSelected(row.id);
      setForm(toPayload(row));
      if (key.trim()) {
        const result = await saveAIKey(row, key.trim());
        setKeyInfo(result);
        setKey('');
        setMessage(
          result.storage === 'encrypted'
            ? settingsCopy.encryptedKey
            : settingsCopy.sessionKey,
        );
      } else {
        setKeyInfo(await aiKeyStatus(row));
        setMessage(settingsCopy.configSaved);
      }
      return row;
    },
    onError: (e) => setError(formatError(e)),
    onSuccess: () => {
      setError('');
      void client.invalidateQueries({ queryKey: ['ai-providers'] });
    },
  });
  const test = useMutation({
    onMutate: clearFeedback,
    mutationFn: (image: boolean) => {
      if (!saved || saved.model === '__select_model__')
        throw new Error(settingsCopy.chooseModel);
      return testAIProvider(saved, image);
    },
    onSuccess: (result) => {
      updateCache(result.provider);
      setError('');
      setMessage(
        settingsCopy.verificationUsage(JSON.stringify(result.usage)),
      );
    },
    onError: (e) => setError(formatError(e)),
  });
  const discover = useMutation({
    onMutate: () => { clearFeedback(); setModels([]); },
    mutationFn: () => {
      if (!saved) throw new Error(settingsCopy.saveFirst);
      return discoverAIModels(saved);
    },
    onSuccess: (result) => {
      setModels(result);
      setMessage(
        settingsCopy.modelsFound(result.length),
      );
      setError('');
    },
    onError: (e) => setError(formatError(e)),
  });
  const remove = useMutation({
    onMutate: clearFeedback,
    mutationFn: deleteAIProvider,
    onSuccess: () => {
      ++selectionVersion.current;
      setSelected(null);
      setForm(initial);
      setKeyInfo({ configured: false, storage: 'none' });
      void client.invalidateQueries({ queryKey: ['ai-providers'] });
    },
    onError: (e) => setError(formatError(e)),
  });
  const busy =
    save.isPending || test.isPending || discover.isPending || remove.isPending;
  const dirty =
    key.trim().length > 0 || (saved &&
    JSON.stringify(toPayload(saved)) !==
      JSON.stringify({ ...form, model: form.model || '__select_model__' }));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{settingsCopy.aiTitle}</CardTitle>
        <p className="text-sm text-muted-foreground">{settingsCopy.aiDescription}</p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
          <div className="ledger-well self-start space-y-2 p-3">
            {query.data?.map((row) => (
              <button
                key={row.id}
                disabled={busy}
                aria-pressed={selected === row.id}
                className={`ledger-control w-full rounded-xl border p-3 text-left ${selected === row.id ? 'border-primary/50 bg-accent' : 'border-border/70 bg-card hover:bg-surface-strong'}`}
                onClick={() => choose(row)}
              >
                <strong className="block text-sm">
                  {row.name} {row.is_default ? settingsCopy.isDefault : ''}
                </strong>
                <span className="mt-1 block text-xs text-muted-foreground break-all">
                  {row.model === '__select_model__' ? settingsCopy.modelPending : row.model}{' '}
                  · {row.image_verified ? settingsCopy.imageTested : settingsCopy.noImageTest}
                </span>
              </button>
            ))}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                initialized.current = true;
                ++selectionVersion.current;
                setSelected(null);
                setForm(initial);
                setKey('');
                setModels([]);
                setKeyInfo({ configured: false, storage: 'none' });
                setMessage('');
                setError('');
              }}
            >{settingsCopy.addProvider}</Button>
            {query.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {formatError(query.error)}
              </p>
            ) : null}
          </div>
          <form
            className="min-w-0 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy) save.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label>{settingsCopy.configName}<Input
                  required
                  disabled={busy}
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                Provider
                <Select
                  disabled={busy}
                  value={form.provider}
                  onChange={(event) => {
                    const provider = event.target
                      .value as AIProvider['provider'];
                    const preset = presets[provider];
                    setForm((current) => ({
                      ...current,
                      provider,
                      protocol: preset.protocol,
                      base_url: preset.url,
                      model: preset.model,
                      name: preset.name,
                    }));
                    clearEndpointDrafts();
                  }}
                  options={Object.entries(presets).map(([value, item]) => ({
                    value,
                    label: item.name,
                  }))}
                />
              </label>
            </div>
            <label className="block">
              API Base URL
              <Input
                required
                disabled={busy}
                value={form.base_url}
                placeholder="https://your-provider.example/v1"
                onChange={(event) => {
                  clearEndpointDrafts();
                  setForm((current) => ({
                    ...current,
                    base_url: event.target.value,
                  }));
                }}
              />
              <span className="mt-1 block text-xs text-muted-foreground">{settingsCopy.urlHelp}</span>
            </label>
            <label className="block">
              API Key
              <Input
                disabled={busy}
                type="password"
                autoComplete="new-password"
                value={key}
                onChange={(event) => setKey(event.target.value)}
                placeholder={
                  sameEndpoint && keyInfo.configured
                    ? settingsCopy.keyConfigured
                    : settingsCopy.keyPlaceholder
                }
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                {sameEndpoint && keyInfo.configured
                  ? settingsCopy.keyStatus(keyInfo.storage === 'encrypted' ? '本机加密保存' : '仅当前会话')
                  : settingsCopy.notConfigured}{' '}{settingsCopy.hiddenKey}</span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>{settingsCopy.protocol}<Select
                  disabled={busy}
                  value={form.protocol}
                  onChange={(event) => {
                    clearEndpointDrafts();
                    setForm((current) => ({
                      ...current,
                      protocol: event.target.value as AIProvider['protocol'],
                    }));
                  }}
                  options={
                    form.provider === 'gemini'
                      ? [{ value: 'gemini', label: 'Gemini generateContent' }]
                      : form.provider === 'anthropic'
                        ? [{ value: 'anthropic', label: 'Anthropic Messages' }]
                        : [
                            {
                              value: 'responses',
                              label: settingsCopy.responses,
                            },
                            {
                              value: 'chat',
                              label: settingsCopy.chat,
                            },
                          ]
                  }
                />
              </label>
              <label>{settingsCopy.modelId}<Input
                  disabled={busy}
                  value={form.model === '__select_model__' ? '' : form.model}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      model: event.target.value,
                    }))
                  }
                  placeholder={settingsCopy.modelPlaceholder}
                />
              </label>
            </div>
            {sameEndpoint && models.length ? (
              <label className="block">{settingsCopy.modelOptions}<Select
                  disabled={busy}
                  value={form.model}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      model: event.target.value,
                    }))
                  }
                  options={[
                    { value: '__select_model__', label: settingsCopy.modelPrompt },
                    ...models.map((model) => ({
                      value: model.id,
                      label: `${model.id}${model.input_modalities.includes('image') ? settingsCopy.imageInput : ''}`,
                    })),
                  ]}
                />
              </label>
            ) : null}
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  disabled={busy}
                  type="checkbox"
                  checked={form.allow_local_http}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      allow_local_http: event.target.checked,
                    }))
                  }
                />{settingsCopy.loopback}</label>
              <label className="flex items-center gap-2">
                <input
                  disabled={busy}
                  type="checkbox"
                  checked={form.is_default}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      is_default: event.target.checked,
                    }))
                  }
                />{settingsCopy.defaultProvider}</label>
            </div>
            {saved ? (
              <p className="text-xs text-muted-foreground">{settingsCopy.connection}{saved.text_verified ? settingsCopy.verified : settingsCopy.unverified}{settingsCopy.imageStatus}{saved.image_verified ? settingsCopy.verified : settingsCopy.unverified}{settingsCopy.nonSensitiveTest}</p>
            ) : null}
            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
              >
                {error}
              </p>
            ) : null}
            {message ? (
              <p
                role="status"
                className="rounded-xl bg-secondary p-3 text-sm break-words"
              >
                {message}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {save.isPending ? settingsCopy.saving : settingsCopy.saveConfig}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !saved || !!dirty}
                onClick={() => discover.mutate()}
              >{settingsCopy.loadModels}</Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !saved || !!dirty}
                onClick={() => test.mutate(false)}
              >{settingsCopy.testConnection}</Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !saved || !!dirty}
                onClick={() => test.mutate(true)}
              >{settingsCopy.verifyImage}</Button>
              {saved ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(settingsCopy.confirmDelete))
                      remove.mutate(saved);
                  }}
                >{settingsCopy.deleteConfig}</Button>
              ) : null}
            </div>
            {busy ? (
              <p className="text-xs text-muted-foreground">{settingsCopy.pending}</p>
            ) : null}
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
