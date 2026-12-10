import { settingsCopy } from '../../content/settingsCopy';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ScanText } from 'lucide-react';
import { Badge } from '../ui/badge';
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
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_PROVIDER_FORM,
  applyProviderPreset,
  canStartCreate,
  resolveModeAfterDelete,
  resolveNextPresetProvider,
} from './aiProviderState';

const providerQueryKey = ['ai-providers'] as const;
const providerOptions = Object.entries(AI_PROVIDER_PRESETS).map(([value, preset]) => ({ value, label: preset.name }));
const protocolOptions = {
  gemini: [{ value: 'gemini', label: 'Gemini generateContent' }],
  anthropic: [{ value: 'anthropic', label: 'Anthropic Messages' }],
  compatible: [
    { value: 'responses', label: settingsCopy.responses },
    { value: 'chat', label: settingsCopy.chat },
  ],
};
const unknownKeyInfo = { configured: false, storage: 'none' };
const unselectedModel = '__select_model__';
const fieldLabel = 'block text-sm font-medium';

type ProviderView =
  | { mode: 'empty' }
  | { mode: 'create'; previousId: string | null }
  | { mode: 'edit'; selectedId: string };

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
  const id = useId();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: providerQueryKey,
    queryFn: fetchAIProviders,
  });
  const [view, setView] = useState<ProviderView>({ mode: 'empty' });
  const { mode } = view;
  const selected = view.mode === 'edit' ? view.selectedId : undefined;
  const saved = query.data?.find((row) => row.id === selected);
  const [form, setForm] = useState<ProviderPayload>(DEFAULT_PROVIDER_FORM);
  const [key, setKey] = useState('');
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [models, setModels] = useState<
      { id: string; name: string; input_modalities: string[] }[]
    >([]);
  const [keyInfo, setKeyInfo] = useState(unknownKeyInfo);
  const selectionVersion = useRef(0);
  const submitting = useRef(false);
  const nameField = useRef<HTMLInputElement>(null);
  const addProviderButton = useRef<HTMLButtonElement>(null);
  const focusAfterTransition = useRef<{ mode: ProviderView['mode']; target: 'name' | 'add' } | null>(null);

  const clearFeedback = useCallback(() => {
    setError('');
    setMessage('');
  }, []);
  const clearEndpointDrafts = useCallback(() => {
    setKey('');
    setModels([]);
    clearFeedback();
  }, [clearFeedback]);
  const choose = useCallback((row: AIProvider | null) => {
    const version = ++selectionVersion.current;
    setView(row ? { mode: 'edit', selectedId: row.id } : { mode: 'empty' });
    setForm(row ? toPayload(row) : DEFAULT_PROVIDER_FORM);
    clearEndpointDrafts();
    setKeyInfo(unknownKeyInfo);
    if (!row) return;
    void aiKeyStatus(row)
      .then((info) => { if (version === selectionVersion.current) setKeyInfo(info); })
      .catch((e) => { if (version === selectionVersion.current) setError(formatError(e)); });
  }, [clearEndpointDrafts]);
  const sameEndpoint = !!saved && form.provider === saved.provider && form.protocol === saved.protocol && form.base_url === saved.base_url;
  const updateForm = (patch: Partial<ProviderPayload>) => {
    setForm((current) => ({ ...current, ...patch }));
    clearFeedback();
  };
  const updateCache = (row: AIProvider) =>
    client.setQueryData<AIProvider[]>(providerQueryKey, (old = []) =>
      old.some((item) => item.id === row.id)
        ? old.map((item) => item.id === row.id ? row : item)
        : [...old, row],
    );
  const save = useMutation({
    onMutate: clearFeedback,
    mutationFn: async () => {
      ++selectionVersion.current;
      const row = await saveAIProvider(
        { ...form, model: form.model.trim() || unselectedModel },
        selected,
      );
      updateCache(row);
      // The configuration already exists even if storing its key fails.
      setView({ mode: 'edit', selectedId: row.id });
      setForm(toPayload(row));
      if (!sameEndpoint) setKeyInfo(unknownKeyInfo);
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
      void client.invalidateQueries({ queryKey: providerQueryKey });
    },
    onSettled: () => { submitting.current = false; },
  });
  const test = useMutation({
    onMutate: clearFeedback,
    mutationFn: (image: boolean) => {
      if (!saved || saved.model === unselectedModel)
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
    onSuccess: (_, removed) => {
      const remaining = (client.getQueryData<AIProvider[]>(providerQueryKey) ?? []).filter((row) => row.id !== removed.id);
      client.setQueryData(providerQueryKey, remaining);
      const next = resolveModeAfterDelete(remaining);
      focusAfterTransition.current = { mode: next.mode, target: next.nextSelected ? 'name' : 'add' };
      choose(next.nextSelected);
      void client.invalidateQueries({ queryKey: providerQueryKey });
    },
    onError: (e) => setError(formatError(e)),
  });
  const busy =
    save.isPending || test.isPending || discover.isPending || remove.isPending;
  const dirty =
    key.trim().length > 0 || (saved &&
    JSON.stringify(toPayload(saved)) !==
      JSON.stringify({ ...form, model: form.model || unselectedModel }));
  const savedActionsDisabled = busy || !saved || !!dirty;

  useEffect(() => {
    if (busy || !query.data || mode === 'create' || saved) return;
    const { nextSelected } = resolveModeAfterDelete(query.data);
    if (nextSelected || mode === 'edit') choose(nextSelected);
  }, [busy, query.data, mode, saved, choose]);

  useEffect(() => {
    const request = focusAfterTransition.current;
    if (busy || request?.mode !== mode) return;
    const target = request.target === 'name' ? nameField.current : addProviderButton.current;
    if (!target || target.disabled) return;
    focusAfterTransition.current = null;
    target.focus();
  }, [busy, mode, query.data]);

  const startCreate = () => {
    if (busy || !canStartCreate(mode)) return;
    ++selectionVersion.current;
    clearEndpointDrafts();
    setKeyInfo(unknownKeyInfo);
    setForm(applyProviderPreset(DEFAULT_PROVIDER_FORM, resolveNextPresetProvider(query.data ?? [])));
    focusAfterTransition.current = { mode: 'create', target: 'name' };
    setView({ mode: 'create', previousId: selected ?? null });
  };

  const cancelCreate = () => {
    if (busy || view.mode !== 'create') return;
    const rows = query.data ?? [];
    const next = rows.find((row) => row.id === view.previousId) ?? resolveModeAfterDelete(rows).nextSelected;
    focusAfterTransition.current = { mode: next ? 'edit' : 'empty', target: 'add' };
    choose(next);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{settingsCopy.aiTitle}</CardTitle>
        <p className="text-sm text-muted-foreground">{settingsCopy.aiDescription}</p>
      </CardHeader>
      <CardContent>
        {query.isError ? (
          <p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]">
            {formatError(query.error)}
          </p>
        ) : null}
        {mode === 'empty' && query.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">{settingsCopy.loading}</p>
        ) : null}
        {mode === 'empty' && query.data?.length === 0 ? (
          <div className="ledger-well flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
            <div className="flex min-w-0 items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-card text-muted-foreground">
                <ScanText aria-hidden="true" className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h4 className="text-balance text-sm font-semibold">{settingsCopy.emptyProviderTitle}</h4>
                <p className="text-sm text-muted-foreground">{settingsCopy.emptyProviderDescription}</p>
              </div>
            </div>
            <Button ref={addProviderButton} type="button" disabled={busy} onClick={startCreate}>
              <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />{settingsCopy.addProvider}
            </Button>
          </div>
        ) : null}
        {mode !== 'empty' && <div className="grid gap-5 xl:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
          <div className="ledger-well self-start space-y-2 p-3">
            <h4 className="text-xs font-semibold text-muted-foreground">{settingsCopy.savedProviders}</h4>
            {query.data?.length ? query.data.map((row) => {
              const active = mode === 'edit' && selected === row.id;
              return (
                <button
                  key={row.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  className={`ledger-control w-full rounded-xl border p-3 text-left disabled:opacity-60 ${active ? 'border-primary/50 bg-accent' : 'border-border/70 bg-card hover:bg-surface-strong'}`}
                  onClick={() => { if (!active) choose(row); }}
                >
                  <strong className="block text-sm [overflow-wrap:anywhere]">
                    {row.name} {row.is_default ? settingsCopy.isDefault : ''}
                  </strong>
                  <span className="mt-1 block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {row.model === unselectedModel ? settingsCopy.modelPending : row.model}{' '}
                    <span className="whitespace-nowrap">· {row.image_verified ? settingsCopy.imageTested : settingsCopy.noImageTest}</span>
                  </span>
                </button>
              );
            }) : <p className="text-xs text-muted-foreground">{settingsCopy.noSavedProviders}</p>}
            {mode === 'create' ? (
              <div className="space-y-1.5 rounded-xl border border-primary/50 bg-accent p-3 text-accent-foreground">
                <p className="text-sm font-semibold [overflow-wrap:anywhere]">{form.name.trim() || AI_PROVIDER_PRESETS[form.provider].name}</p>
                <Badge variant="outline">{settingsCopy.newProviderDraft}</Badge>
              </div>
            ) : (
              <Button ref={addProviderButton} type="button" variant="outline" className="w-full" disabled={busy} onClick={startCreate}>
                <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />{settingsCopy.addProvider}
              </Button>
            )}
          </div>
          <form
            aria-labelledby={`${id}-mode`}
            className="min-w-0 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (busy || submitting.current) return;
              submitting.current = true;
              save.mutate();
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge id={`${id}-mode`} variant={mode === 'create' ? 'default' : 'outline'} className="whitespace-normal [overflow-wrap:anywhere]">
                  {mode === 'create' ? settingsCopy.createProvider : saved ? settingsCopy.editingProvider(saved.name) : settingsCopy.editProvider}
                </Badge>
                {mode === 'create' || dirty ? (
                  <Badge variant="subtle">{mode === 'create' ? settingsCopy.unsavedProviderDraft : settingsCopy.unsavedProviderChanges}</Badge>
                ) : null}
              </div>
              {mode === 'create' ? (
                <Button type="button" variant="ghost" size="sm" className="ml-auto" disabled={busy} onClick={cancelCreate}>
                  {settingsCopy.cancelCreate}
                </Button>
              ) : null}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor={`${id}-name`} className={fieldLabel}>{settingsCopy.configName}</label>
                <Input
                  ref={nameField}
                  id={`${id}-name`}
                  required
                  disabled={busy}
                  value={form.name}
                  onChange={(event) => updateForm({ name: event.target.value })}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor={`${id}-provider`} className={fieldLabel}>{settingsCopy.provider}</label>
                <Select
                  id={`${id}-provider`}
                  disabled={busy}
                  value={form.provider}
                  onChange={(event) => {
                    const provider = event.target.value as AIProvider['provider'];
                    setForm((current) => applyProviderPreset(current, provider));
                    clearEndpointDrafts();
                  }}
                  options={providerOptions}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${id}-url`} className={fieldLabel}>{settingsCopy.apiBaseUrl}</label>
              <Input
                id={`${id}-url`}
                aria-describedby={`${id}-url-help`}
                required
                disabled={busy}
                value={form.base_url}
                placeholder="https://your-provider.example/v1"
                onChange={(event) => {
                  const base_url = event.target.value;
                  clearEndpointDrafts();
                  setForm((current) => ({ ...current, base_url }));
                }}
              />
              <p id={`${id}-url-help`} className="text-xs text-muted-foreground">{settingsCopy.urlHelp}</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${id}-key`} className={fieldLabel}>{settingsCopy.apiKey}</label>
              <Input
                id={`${id}-key`}
                aria-describedby={`${id}-key-help`}
                disabled={busy}
                type="password"
                autoComplete="new-password"
                value={key}
                onChange={(event) => {
                  setKey(event.target.value);
                  clearFeedback();
                }}
                placeholder={
                  sameEndpoint && keyInfo.configured
                    ? settingsCopy.keyConfigured
                    : settingsCopy.keyPlaceholder
                }
              />
              <p id={`${id}-key-help`} className="text-xs text-muted-foreground">
                {sameEndpoint && keyInfo.configured
                  ? settingsCopy.keyStatus(keyInfo.storage === 'encrypted' ? '本机加密保存' : '仅当前会话')
                  : settingsCopy.notConfigured}{' '}{settingsCopy.hiddenKey}</p>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor={`${id}-protocol`} className={fieldLabel}>{settingsCopy.protocol}</label>
                <Select
                  id={`${id}-protocol`}
                  disabled={busy}
                  value={form.protocol}
                  onChange={(event) => {
                    const protocol = event.target.value as AIProvider['protocol'];
                    clearEndpointDrafts();
                    setForm((current) => ({ ...current, protocol }));
                  }}
                  options={form.provider === 'gemini' || form.provider === 'anthropic'
                    ? protocolOptions[form.provider]
                    : protocolOptions.compatible}
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor={`${id}-model`} className={fieldLabel}>{settingsCopy.modelId}</label>
                <Input
                  id={`${id}-model`}
                  disabled={busy}
                  value={form.model === unselectedModel ? '' : form.model}
                  onChange={(event) => updateForm({ model: event.target.value })}
                  placeholder={settingsCopy.modelPlaceholder}
                />
              </div>
            </div>
            {sameEndpoint && models.length ? (
              <div className="space-y-1.5">
                <label htmlFor={`${id}-models`} className={fieldLabel}>{settingsCopy.modelOptions}</label>
                <Select
                  id={`${id}-models`}
                  disabled={busy}
                  value={form.model}
                  onChange={(event) => updateForm({ model: event.target.value })}
                  options={[
                    { value: unselectedModel, label: settingsCopy.modelPrompt },
                    ...models.map((model) => ({
                      value: model.id,
                      label: `${model.id}${model.input_modalities.includes('image') ? settingsCopy.imageInput : ''}`,
                    })),
                  ]}
                />
              </div>
            ) : null}
            <div className="flex flex-wrap gap-4 text-sm">
              <label htmlFor={`${id}-loopback`} className="flex items-center gap-2">
                <input
                  id={`${id}-loopback`}
                  disabled={busy}
                  type="checkbox"
                  checked={form.allow_local_http}
                  onChange={(event) => updateForm({ allow_local_http: event.target.checked })}
                />{settingsCopy.loopback}</label>
              <label htmlFor={`${id}-default`} className="flex items-center gap-2">
                <input
                  id={`${id}-default`}
                  disabled={busy}
                  type="checkbox"
                  checked={form.is_default}
                  onChange={(event) => updateForm({ is_default: event.target.checked })}
                />{settingsCopy.defaultProvider}</label>
            </div>
            {saved ? (
              <p className="text-xs text-muted-foreground">{settingsCopy.connection}{saved.text_verified ? settingsCopy.verified : settingsCopy.unverified}{settingsCopy.imageStatus}{saved.image_verified ? settingsCopy.verified : settingsCopy.unverified}{settingsCopy.nonSensitiveTest}</p>
            ) : null}
            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]"
              >
                {error}
              </p>
            ) : null}
            {message ? (
              <p
                role="status"
                className="rounded-xl bg-secondary p-3 text-sm [overflow-wrap:anywhere]"
              >
                {message}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="min-w-24" disabled={busy}>
                {save.isPending ? settingsCopy.saving : settingsCopy.saveConfig}
              </Button>
              {mode === 'create' ? (
                <Button type="button" variant="outline" disabled={busy} onClick={cancelCreate}>
                  {settingsCopy.cancelCreate}
                </Button>
              ) : saved ? (
                <>
                  <Button type="button" variant="outline" disabled={savedActionsDisabled} onClick={() => discover.mutate()}>
                    {settingsCopy.loadModels}
                  </Button>
                  <Button type="button" variant="outline" disabled={savedActionsDisabled} onClick={() => test.mutate(false)}>
                    {settingsCopy.testConnection}
                  </Button>
                  <Button type="button" variant="outline" disabled={savedActionsDisabled} onClick={() => test.mutate(true)}>
                    {settingsCopy.verifyImage}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={savedActionsDisabled}
                    onClick={() => {
                      if (window.confirm(settingsCopy.confirmDelete)) remove.mutate(saved);
                    }}
                  >{settingsCopy.deleteConfig}</Button>
                </>
              ) : null}
            </div>
            {mode === 'create' ? (
              <p className="text-xs text-muted-foreground">{settingsCopy.saveBeforeVerify}</p>
            ) : null}
            {busy ? (
              <p className="text-xs text-muted-foreground">{settingsCopy.pending}</p>
            ) : null}
          </form>
        </div>}
      </CardContent>
    </Card>
  );
}
