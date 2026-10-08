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
  custom: { url: '', protocol: 'responses', name: '自定义兼容接口', model: '' },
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
  const choose = useCallback((row: AIProvider) => {
    setSelected(row.id);
    setForm(toPayload(row));
    setKey('');
    setModels([]);
    setError('');
    setMessage('');
    void aiKeyStatus(row)
      .then(setKeyInfo)
      .catch(() => setKeyInfo({ configured: false, storage: 'none' }));
  }, []);
  useEffect(() => {
    if (!initialized.current && query.data) {
      initialized.current = true;
      const row = query.data.find((row) => row.is_default) ?? query.data[0];
      if (row) choose(row);
    }
  }, [query.data, choose]);
  const saved = query.data?.find((row) => row.id === selected);
  const updateCache = (row: AIProvider) =>
    client.setQueryData<AIProvider[]>(['ai-providers'], (old) => [
      ...(old ?? []).filter((item) => item.id !== row.id),
      row,
    ]);
  const save = useMutation({
    mutationFn: async () => {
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
            ? '配置已保存；密钥已在本机加密保存。'
            : '配置已保存；密钥仅在本次会话中使用，不会明文落盘。',
        );
      } else {
        setKeyInfo(await aiKeyStatus(row));
        setMessage('配置已保存。未选择模型时可先读取模型列表，再保存模型。');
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
    mutationFn: (image: boolean) => {
      if (!saved || saved.model === '__select_model__')
        throw new Error('请保存一个真实模型ID后再测试');
      return testAIProvider(saved, image);
    },
    onSuccess: (result) => {
      updateCache(result.provider);
      setError('');
      setMessage(
        `验证通过。服务返回用量：${JSON.stringify(result.usage)}；不推测费用。`,
      );
    },
    onError: (e) => setError(formatError(e)),
  });
  const discover = useMutation({
    mutationFn: () => {
      if (!saved) throw new Error('请先保存连接与密钥');
      return discoverAIModels(saved);
    },
    onSuccess: (result) => {
      setModels(result);
      setMessage(
        `获取到${result.length}个模型。请选模型后保存；图片能力仍需单独验证。`,
      );
      setError('');
    },
    onError: (e) => setError(formatError(e)),
  });
  const remove = useMutation({
    mutationFn: deleteAIProvider,
    onSuccess: () => {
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
    saved &&
    JSON.stringify(toPayload(saved)) !==
      JSON.stringify({ ...form, model: form.model || '__select_model__' });
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI 识别服务</CardTitle>
        <p className="text-sm text-muted-foreground">
          使用自己的API账户。密钥不会进入账本、迁移包或日志；图片与财务资料只在你确认后发送。
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <div className="space-y-2">
            {query.data?.map((row) => (
              <button
                key={row.id}
                disabled={busy}
                aria-pressed={selected === row.id}
                className={`w-full rounded-xl border p-3 text-left ${selected === row.id ? 'border-primary bg-primary/5' : 'bg-card'}`}
                onClick={() => choose(row)}
              >
                <strong className="block text-sm">
                  {row.name} {row.is_default ? '· 默认' : ''}
                </strong>
                <span className="mt-1 block text-xs text-muted-foreground break-all">
                  {row.model === '__select_model__' ? '待选择模型' : row.model}{' '}
                  · {row.image_verified ? '图片已验证' : '图片未验证'}
                </span>
              </button>
            ))}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setSelected(null);
                setForm(initial);
                setKey('');
                setModels([]);
                setKeyInfo({ configured: false, storage: 'none' });
                setError('');
              }}
            >
              新增服务配置
            </Button>
            {query.isError ? (
              <p role="alert" className="text-sm text-destructive">
                {formatError(query.error)}
              </p>
            ) : null}
          </div>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                配置名称
                <Input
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
                    setModels([]);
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
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    base_url: event.target.value,
                  }))
                }
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                远程须为HTTPS；不要把密钥放进URL。更换地址或协议后须重新填写密钥。
              </span>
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
                  keyInfo.configured
                    ? '已配置，不重复填写则保留'
                    : '填写你的API Key；Web端仅在会话内存使用'
                }
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                {keyInfo.configured
                  ? `密钥状态：${keyInfo.storage === 'encrypted' ? '本机加密保存' : '仅当前会话'}`
                  : '尚未保存密钥；自托管也可使用服务端环境配置。'}{' '}
                密钥保存后不可回读。
              </span>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                协议
                <Select
                  disabled={busy}
                  value={form.protocol}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      protocol: event.target.value as AIProvider['protocol'],
                    }))
                  }
                  options={
                    form.provider === 'gemini'
                      ? [{ value: 'gemini', label: 'Gemini generateContent' }]
                      : form.provider === 'anthropic'
                        ? [{ value: 'anthropic', label: 'Anthropic Messages' }]
                        : [
                            {
                              value: 'responses',
                              label: 'OpenAI Responses 兼容',
                            },
                            {
                              value: 'chat',
                              label: 'OpenAI Chat Completions 兼容',
                            },
                          ]
                  }
                />
              </label>
              <label>
                模型ID
                <Input
                  disabled={busy}
                  value={form.model === '__select_model__' ? '' : form.model}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      model: event.target.value,
                    }))
                  }
                  placeholder="可先保存连接，再获取模型列表"
                />
              </label>
            </div>
            {models.length ? (
              <label className="block">
                选择服务端模型
                <Select
                  disabled={busy}
                  value={form.model}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      model: event.target.value,
                    }))
                  }
                  options={[
                    { value: '__select_model__', label: '请选择模型' },
                    ...models.map((model) => ({
                      value: model.id,
                      label: `${model.id}${model.input_modalities.includes('image') ? ' · 声明图片输入' : ''}`,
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
                />
                允许本机HTTP服务（仅loopback）
              </label>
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
                />
                设为默认服务
              </label>
            </div>
            {saved ? (
              <p className="text-xs text-muted-foreground">
                连接：{saved.text_verified ? '已验证' : '待验证'} · 图片：
                {saved.image_verified ? '已验证' : '待验证'}
                。测试图片为应用生成的非敏感图，不使用你的截图。
              </p>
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
                {save.isPending ? '保存中…' : '保存配置'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !saved || !!dirty}
                onClick={() => discover.mutate()}
              >
                获取模型列表
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !saved || !!dirty}
                onClick={() => test.mutate(false)}
              >
                测试连接
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !saved || !!dirty}
                onClick={() => test.mutate(true)}
              >
                验证图片能力
              </Button>
              {saved ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm('删除此服务配置与保存的密钥？'))
                      remove.mutate(saved);
                  }}
                >
                  删除配置
                </Button>
              ) : null}
            </div>
            {busy ? (
              <p className="text-xs text-muted-foreground">
                处理中，请稍候。连接/图片测试有明确超时，失败不会修改账本。
              </p>
            ) : null}
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
