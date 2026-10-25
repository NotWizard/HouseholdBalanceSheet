import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { FileUp, ImagePlus, Loader2, Pencil, X } from 'lucide-react';
import { PageHeader } from '../layout/PageHeader';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { fetchMembers } from '../../services/members';
import { fetchCategories } from '../../services/categories';
import { fetchHoldings } from '../../services/holdings';
import {
  fetchCashflows,
  fetchCashflowCategories,
  frequencyLabel,
} from '../../services/cashflows';
import {
  cancelRecognition,
  clearSourceImages,
  commitBatch,
  downloadSelectedCSV,
  fetchAIProviders,
  fetchImportBatch,
  fetchImportBatches,
  fetchImportChanges,
  importCSVBatch,
  previewBatch,
  recognizeAI,
  retainedImageURL,
  reviseBatch,
  type ImportBatch,
  type PreviewRow,
} from '../../services/ai';
import { invalidateAllHoldingDependentQueries } from '../../services/holdingRelatedQueries';
import { triggerDownload } from '../../services/migration';
import { formatError } from '../../utils/formatError';
import { formatUtcDateTime } from '../../utils/format';
import type { CategoryNode } from '../../types';
import { importConsentKey } from './importConsent';

const actions: Record<string, string> = {
  insert: '新增',
  update: '更新',
  unchanged: '未变化',
  needs_confirmation: '待确认',
  error: '错误',
};
const statuses: Record<string, string> = {
  recognizing: '识别中',
  draft: '待预检',
  previewed: '待提交',
  committed: '已提交',
  failed: '识别失败',
  interrupted: '已中断',
  cancelled: '已取消',
};
const valid = (row: PreviewRow) =>
  ['insert', 'update', 'unchanged'].includes(row.action);
const text = (value: unknown) => (value == null ? '' : String(value));
function leaves(
  nodes: CategoryNode[],
  prefix = '',
): { id: number; type: string; label: string }[] {
  return nodes.flatMap((node) =>
    node.level === 3
      ? [{ id: node.id, type: node.type, label: prefix + node.name }]
      : leaves(node.children ?? [], prefix + node.name + ' / '),
  );
}
type ImageSource = { file: File; url: string };

export function ImportCenter({ legacyPanel }: { legacyPanel: ReactNode }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const domain = params.get('domain') === 'cashflow' ? 'cashflow' : 'assets';
  const [tab, setTab] = useState<'ai' | 'csv' | 'logs'>('ai');
  const [legacyCSV, setLegacyCSV] = useState(false);
  const [providerId, setProviderId] = useState('');
  const [memberIds, setMemberIds] = useState<number[] | null>(null);
  const [observedAt, setObservedAt] = useState(
    new Date().toLocaleDateString('en-CA'),
  );
  const [instructions, setInstructions] = useState('');
  const [aggregation, setAggregation] = useState('individual');
  const [retain, setRetain] = useState(false);
  const [consent, setConsent] = useState('');
  const [images, setImages] = useState<ImageSource[]>([]);
  const urls = useRef(new Set<string>());
  const [csv, setCSV] = useState<File | null>(null);
  const [batch, setBatch] = useState<ImportBatch | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<{
    index: number;
    record: Record<string, unknown>;
  } | null>(null);
  const [sourceURL, setSourceURL] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [submitConfirm, setSubmitConfirm] = useState(false);
  const keys = useRef(new Map<string, string>());
  const providers = useQuery({
    queryKey: ['ai-providers'],
    queryFn: fetchAIProviders,
  });
  const members = useQuery({ queryKey: ['members'], queryFn: fetchMembers });
  const assetCategories = useQuery({
    queryKey: ['import-asset-categories'],
    queryFn: async () =>
      leaves(
        (
          await Promise.all([
            fetchCategories('asset'),
            fetchCategories('liability'),
          ])
        ).flat(),
      ),
  });
  const cfCategories = useQuery({
    queryKey: ['cashflow', 'categories'],
    queryFn: fetchCashflowCategories,
  });
  const holdings = useQuery({ queryKey: ['holdings'], queryFn: fetchHoldings });
  const cashflows = useQuery({
    queryKey: ['cashflow', 'items'],
    queryFn: fetchCashflows,
  });
  const logs = useQuery({
    queryKey: ['import-batches'],
    queryFn: fetchImportBatches,
    refetchInterval: tab === 'logs' ? 4000 : false,
  });
  const progress = useQuery({
    queryKey: ['import-batch', batch?.id],
    queryFn: () => fetchImportBatch(batch!.id),
    enabled: batch?.status === 'recognizing',
    refetchInterval: 2000,
  });
  const audit = useQuery({
    queryKey: ['import-changes', batch?.id],
    queryFn: () => fetchImportChanges(batch!.id),
    enabled: batch?.status === 'committed',
  });
  const provider =
    providers.data?.find((item) => item.id === providerId) ??
    providers.data?.find((item) => item.is_default) ??
    providers.data?.[0];
  const chosenMembers = memberIds ?? members.data?.map((item) => item.id) ?? [];
  const receiverKey = importConsentKey(provider, domain, chosenMembers);
  const approved = !!receiverKey && consent === receiverKey;
  const acceptBatch = (next: ImportBatch) => {
    setBatch(next);
    setPage(0);
    setSelected(
      next.status === 'committed' &&
        Array.isArray(next.result?.selected_indexes)
        ? (next.result.selected_indexes as number[])
        : (next.preview?.rows.filter(valid).map((row) => row.index) ?? []),
    );
  };
  useEffect(() => {
    if (progress.data) acceptBatch(progress.data);
  }, [progress.data]);
  useEffect(
    () => () => {
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  const closeEditor = useCallback(() => setEditing(null), []);
  const closeSource = useCallback(() => setSourceURL(''), []);
  const closeConfirm = useCallback(() => setSubmitConfirm(false), []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      await client.invalidateQueries({ queryKey: ['import-batches'] });
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  }
  function switchDomain(next: string) {
    if (batch?.status === 'recognizing' || busy) return;
    setParams({ domain: next });
    setLegacyCSV(false);
    setBatch(null);
    setConsent('');
    setError('');
  }
  async function addImages(files: FileList | null) {
    if (!files) return;
    const incoming = Array.from(files);
    if (
      incoming.some(
        (file) =>
          !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
          file.size > 10 * 1024 * 1024,
      )
    ) {
      setError('仅支持PNG/JPEG/WebP，单图最多10MB');
      return;
    }
    if (
      images.length + incoming.length > 20 ||
      [...images.map((item) => item.file), ...incoming].reduce(
        (sum, file) => sum + file.size,
        0,
      ) >
        50 * 1024 * 1024
    ) {
      setError('最多20张，合计50MB；请拆分导入');
      return;
    }
    const next = [...images];
    for (const file of incoming) {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      next.push({ file, url });
    }
    setImages(next);
    setConsent('');
    setError('');
  }
  async function startAI() {
    if (!provider || !approved || !chosenMembers.length)
      throw new Error('请确认AI配置、成员及发送授权');
    const form = new FormData();
    form.append('provider_id', provider.id);
    form.append('domain', domain);
    form.append('member_ids', JSON.stringify(chosenMembers));
    form.append('observed_at', observedAt);
    form.append('instructions', instructions);
    form.append('aggregation', aggregation);
    form.append('retain_images', String(retain));
    images.forEach((item) => form.append('files', item.file));
    acceptBatch(await recognizeAI(provider, form));
  }
  async function saveEdit() {
    if (!editing || !batch) return;
    const records = batch.records.map((record, index) =>
      index === editing.index
        ? {
            ...editing.record,
            user_edited: true,
            match_confirmed: Boolean(editing.record.existing_id),
            _error: null,
          }
        : record,
    );
    const revised = await reviseBatch(batch, records);
    acceptBatch(await previewBatch(revised.id));
    setEditing(null);
  }
  function patchRecord(field: string, value: unknown) {
    setEditing((old) =>
      old ? { ...old, record: { ...old.record, [field]: value } } : old,
    );
  }
  function chooseTarget(value: string) {
    if (!editing) return;
    const target = (domain === 'assets' ? holdings.data : cashflows.data)?.find(
      (item) => item.id === Number(value),
    );
    setEditing({
      ...editing,
      record: target
        ? {
            ...editing.record,
            ...target,
            amount_original: editing.record.amount_original,
            currency: editing.record.currency || target.currency,
            existing_id: target.id,
            force_insert: false,
          }
        : {
            ...editing.record,
            existing_id: null,
            holding_id: null,
            item_id: null,
            force_insert: value === 'new',
          },
    });
  }
  async function showSource(row: PreviewRow) {
    if (!batch) return;
    const sources = (batch.result?.sources ?? []) as {
      id: string;
      name: string;
      sha256: string;
      retained: boolean;
    }[];
    const source = sources.find(
      (item) => item.id === row.evidence.source_file_id,
    );
    if (!source) {
      setNotice('本条来自文案说明或合并证据，请查看行内证据文字。');
      return;
    }
    for (const image of images) {
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', await image.file.arrayBuffer()),
        ),
      )
        .map((value) => value.toString(16).padStart(2, '0'))
        .join('');
      if (digest === source.sha256) {
        setSourceURL(image.url);
        setSourceTitle(source.name);
        return;
      }
    }
    const url = await retainedImageURL(batch.id, source.id);
    urls.current.add(url);
    setSourceURL(url);
    setSourceTitle(source.name);
  }
  async function submit() {
    if (!batch) return;
    const key = keys.current.get(batch.id) ?? crypto.randomUUID();
    keys.current.set(batch.id, key);
    const result = await commitBatch(batch, selected, key);
    setSubmitConfirm(false);
    acceptBatch(await fetchImportBatch(batch.id));
    setNotice(
      `提交完成：新增 ${result.inserted} 项，更新 ${result.updated} 项，未变化 ${result.skipped} 项。未勾选行和未出现的原有条目保持不变。`,
    );
    await invalidateAllHoldingDependentQueries(client);
    await client.invalidateQueries({ queryKey: ['cashflow'] });
  }
  function template() {
    const header =
      domain === 'assets'
        ? 'type,name,member,category_l1,category_l2,category_l3,currency,amount_original,target_ratio'
        : 'direction,name,member,category,currency,amount_original,frequency_unit,interval,effective_from,effective_to,one_off_date,status,note';
    triggerDownload(
      '\ufeff' + header + '\r\n',
      `homefolio-${domain}-template.csv`,
      'text/csv;charset=utf-8',
    );
  }
  const rows = batch?.preview?.rows ?? [];
  const shown = rows.filter((row) => filter === 'all' || row.action === filter);
  const record = editing?.record ?? {};
  const targets = (domain === 'assets' ? holdings.data : cashflows.data) ?? [];
  return (
    <div className="space-y-6">
      <PageHeader
        title="数据导入"
        description="从截图、文案或 CSV 整理数据。先看清变化，再决定更新哪些条目。"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="导入方式"
        >
          {(
            [
              ['ai', 'AI 导入更新'],
              ['csv', 'CSV 导入'],
              ['logs', '导入记录'],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              variant={tab === value ? 'default' : 'outline'}
              onClick={() => {
                setTab(value);
                setLegacyCSV(false);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          数据领域
          <Select
            aria-label="数据领域"
            value={domain}
            disabled={busy || batch?.status === 'recognizing'}
            onChange={(e) => switchDomain(e.target.value)}
            options={[
              { value: 'assets', label: '资产负债' },
              { value: 'cashflow', label: '现金流估算' },
            ]}
          />
        </label>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
        >
          {notice}
        </p>
      )}
      {tab === 'csv' && domain === 'assets' ? (
        <div className="flex flex-wrap items-center justify-between gap-3" role="group" aria-label="CSV 导入模式">
          <p className="text-sm text-muted-foreground">
            {legacyCSV ? '当前使用旧版资产负债 CSV 导入。' : '默认使用新版 CSV 预检与确认流程。'}
          </p>
          <Button
            variant="outline"
            disabled={busy || batch?.status === 'recognizing'}
            aria-pressed={legacyCSV}
            onClick={() => setLegacyCSV(!legacyCSV)}
          >
            {legacyCSV ? '返回新版 CSV 导入' : '使用旧版 CSV 兼容'}
          </Button>
        </div>
      ) : null}
      {tab === 'csv' && domain === 'assets' && legacyCSV ? (
        legacyPanel
      ) : tab === 'logs' ? (
        <Card>
          <CardHeader>
            <CardTitle>最近导入记录</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {logs.isLoading ? (
              <p>正在加载…</p>
            ) : logs.isError ? (
              <p role="alert">{formatError(logs.error)}</p>
            ) : !logs.data?.length ? (
              <p className="text-muted-foreground">还没有导入批次。</p>
            ) : (
              logs.data.map((item) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                  key={item.id}
                >
                  <div>
                    <p className="font-medium">
                      {item.domain === 'assets' ? '资产负债' : '现金流'} ·{' '}
                      {item.source === 'ai' ? 'AI' : item.source.toUpperCase()}{' '}
                      · {statuses[item.status] ?? item.status}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatUtcDateTime(item.created_at)} ·{' '}
                      {item.filename}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const loaded = await fetchImportBatch(item.id);
                        setParams({ domain: loaded.domain });
                        acceptBatch(loaded);
                        setLegacyCSV(false);
                        setTab(loaded.source === 'ai' ? 'ai' : 'csv');
                      })
                    }
                  >
                    查看 / 继续
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>
                {tab === 'ai' ? '1. 准备资料' : '1. 上传 CSV'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {tab === 'csv' ? (
                <>
                  <p className="text-sm text-muted-foreground">
                    仅更新预检中勾选的行，未出现的旧条目不会删除。资产目标占比留空时保留原值；现金流频率填写
                    day / week / month / year / once。
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Input
                      aria-label="选择 CSV"
                      type="file"
                      accept=".csv,text/csv"
                      disabled={busy || batch?.status === 'recognizing'}
                      onChange={(e) => setCSV(e.target.files?.[0] ?? null)}
                      className="max-w-md"
                    />
                    <Button variant="outline" onClick={template}>
                      下载字段模板
                    </Button>
                    <Button
                      disabled={!csv || busy}
                      onClick={() =>
                        run(async () =>
                          acceptBatch(await importCSVBatch(csv!, domain)),
                        )
                      }
                    >
                      <FileUp className="mr-2 h-4 w-4" />
                      上传并预检
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-1 text-sm">
                      AI 配置
                      <Select
                        aria-label="AI 配置"
                        value={provider?.id ?? ''}
                        onChange={(e) => {
                          setProviderId(e.target.value);
                          setConsent('');
                        }}
                        options={
                          providers.data?.map((item) => ({
                            value: item.id,
                            label: `${item.name} · ${item.model === '__select_model__' ? '待选模型' : item.model}`,
                          })) ?? []
                        }
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      资料观察日期
                      <Input
                        type="date"
                        value={observedAt}
                        onChange={(e) => setObservedAt(e.target.value)}
                      />
                    </label>
                  </div>
                  {providers.isLoading ? (
                    <p className="text-sm text-muted-foreground">
                      正在读取 AI 配置…
                    </p>
                  ) : providers.isError ? (
                    <p role="alert" className="text-sm text-rose-700">
                      AI 配置加载失败：{formatError(providers.error)}
                      ，请刷新重试。
                    </p>
                  ) : !provider ? (
                    <p className="text-sm">
                      还未配置 AI 服务。
                      <Link className="text-primary underline" to="/settings">
                        前往设置
                      </Link>
                      ，添加服务并验证图片能力。
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground break-all">
                      {provider.base_url} ·{' '}
                      {provider.image_verified
                        ? '图片能力已验证'
                        : '尚未验证图片，仅可发送文案'}{' '}
                      ·{' '}
                      <Link className="text-primary underline" to="/settings">
                        管理 AI 配置
                      </Link>
                    </p>
                  )}
                  <fieldset className="flex flex-wrap gap-3">
                    <legend className="mb-2 text-sm">本次资料所属成员</legend>
                    {members.data?.map((member) => (
                      <label
                        key={member.id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={chosenMembers.includes(member.id)}
                          onChange={(e) => {
                            setMemberIds(
                              e.target.checked
                                ? [...chosenMembers, member.id]
                                : chosenMembers.filter(
                                    (id) => id !== member.id,
                                  ),
                            );
                            setConsent('');
                          }}
                        />
                        {member.name}
                      </label>
                    ))}
                  </fieldset>
                  <div className="rounded-xl border border-dashed p-4">
                    <label className="block text-sm font-medium">
                      <ImagePlus className="mb-2 h-5 w-5" />
                      上传截图（最多20张 / 50MB，单图10MB）
                      <Input
                        className="mt-2"
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        disabled={
                          !provider?.image_verified ||
                          busy ||
                          batch?.status === 'recognizing'
                        }
                        onChange={(e) => {
                          void addImages(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {images.length > 0 && (
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {images.map((image, index) => (
                          <div
                            key={image.url}
                            className="relative rounded-lg border p-2"
                          >
                            <img
                              src={image.url}
                              alt={`待识别资料 ${index + 1}`}
                              className="h-24 w-full object-contain"
                            />
                            <p
                              className="mt-1 truncate text-xs"
                              title={image.file.name}
                            >
                              {image.file.name}
                            </p>
                            <Button
                              variant="outline"
                              className="absolute right-1 top-1 h-7 w-7 p-1"
                              aria-label={`移除 ${image.file.name}`}
                              onClick={() => {
                                URL.revokeObjectURL(image.url);
                                urls.current.delete(image.url);
                                setImages((old) =>
                                  old.filter((item) => item !== image),
                                );
                                setConsent('');
                              }}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <label className="block space-y-1 text-sm">
                    补充说明
                    <textarea
                      className="min-h-28 w-full rounded-lg border bg-card p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      maxLength={12000}
                      value={instructions}
                      placeholder={
                        domain === 'assets'
                          ? '例如：这是自己的两个账户，请按当前市值更新，购买力不要计入现金。'
                          : '例如：工资每月 20000 CNY，保险每年 6000 CNY；仅记录大项估算，不记录实际流水。'
                      }
                      onChange={(e) => {
                        setInstructions(e.target.value);
                        setConsent('');
                      }}
                    />
                  </label>
                  {domain === 'assets' && (
                    <label className="block max-w-md space-y-1 text-sm">
                      整理方式
                      <Select
                        value={aggregation}
                        onChange={(e) => setAggregation(e.target.value)}
                        options={[
                          {
                            value: 'individual',
                            label: '按账户 / 项目提取（推荐）',
                          },
                          {
                            value: 'category',
                            label: '按分类汇总（需人工指定目标）',
                          },
                        ]}
                      />
                    </label>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      className="mt-1"
                      type="checkbox"
                      checked={retain}
                      onChange={(e) => setRetain(e.target.checked)}
                    />
                    保留原图用于后续核对（默认不保留；可在批次中清除，迁移包不含原图）
                  </label>
                  <div className="rounded-lg bg-secondary/50 p-3 text-sm">
                    <label className="flex items-start gap-2">
                      <input
                        className="mt-1"
                        type="checkbox"
                        checked={approved}
                        disabled={
                          !provider || busy || batch?.status === 'recognizing'
                        }
                        onChange={(e) =>
                          setConsent(e.target.checked ? receiverKey : '')
                        }
                      />
                      我确认将以上图片和文案发送给{' '}
                      {provider?.name ?? '所选服务'}
                      ，同时发送所选成员名称、分类及条目匹配信息。不发送完整余额历史或
                      API Key 给其他服务。AI 只生成草稿，不会自动改账。
                    </label>
                  </div>
                  <Button
                    disabled={
                      busy ||
                      batch?.status === 'recognizing' ||
                      !provider ||
                      !approved ||
                      !chosenMembers.length ||
                      (!instructions.trim() && !images.length) ||
                      (!provider.image_verified && images.length > 0)
                    }
                    onClick={() => run(startAI)}
                  >
                    {busy ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    生成识别草稿
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
          {batch && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle>
                    2. {statuses[batch.status] ?? batch.status}
                  </CardTitle>
                  <span className="text-xs text-muted-foreground">
                    版本 {batch.revision} · 批次 {batch.id.slice(0, 8)}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {progress.isError && (
                  <p role="alert" className="text-sm text-rose-700">
                    状态读取失败，任务可能仍在进行；请到导入记录刷新。
                  </p>
                )}
                {batch.status === 'recognizing' ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center gap-3"
                  >
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <p>
                      正在识别资料，账本未修改。可以离开本页，在导入记录中继续。
                    </p>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await cancelRecognition(batch.id);
                          acceptBatch(await fetchImportBatch(batch.id));
                          setNotice(
                            '任务已取消，不会写入账本。已发出的网络请求可能仍需等待超时后释放识别通道。',
                          );
                        })
                      }
                    >
                      取消任务
                    </Button>
                  </div>
                ) : (
                  <>
                    {batch.error && (
                      <p role="alert" className="text-sm text-rose-700">
                        {batch.error}。可重新上传资料重试。
                      </p>
                    )}
                    {batch.status === 'draft' && (
                      <>
                        <p className="text-sm">
                          已提取 {batch.records.length}{' '}
                          条候选记录，尚未写入账本。
                        </p>
                        <Button
                          disabled={busy}
                          onClick={() =>
                            run(async () =>
                              acceptBatch(await previewBatch(batch.id)),
                            )
                          }
                        >
                          生成更新预检
                        </Button>
                      </>
                    )}
                    {batch.preview && (
                      <>
                        <p className="text-sm text-muted-foreground">
                          只提交勾选行；原有条目没有出现在本次资料中时保持不变。待确认或错误行必须更正后再预检。金额显示原币，跨币种变化不推断差额。
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {Object.entries(actions).map(([action, label]) => (
                            <span
                              key={action}
                              className="rounded-lg border px-3 py-2 text-sm"
                            >
                              {label}{' '}
                              {
                                rows.filter((row) => row.action === action)
                                  .length
                              }
                            </span>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <Select
                            aria-label="预检状态筛选"
                            className="max-w-40"
                            value={filter}
                            onChange={(e) => {
                              setFilter(e.target.value);
                              setPage(0);
                            }}
                            options={[
                              { value: 'all', label: '全部记录' },
                              ...Object.entries(actions).map(
                                ([value, label]) => ({ value, label }),
                              ),
                            ]}
                          />
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              setSelected(
                                rows.filter(valid).map((row) => row.index),
                              )
                            }
                          >
                            勾选全部有效行
                          </Button>
                          <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => setSelected([])}
                          >
                            清空选择
                          </Button>
                          <span className="text-sm">
                            已选 {selected.length} / {rows.length}
                          </span>
                        </div>
                        <div className="overflow-x-auto rounded-lg border">
                          <table className="w-full min-w-[860px] text-left text-sm">
                            <thead className="border-b bg-secondary/45">
                              <tr>
                                {[
                                  '选择',
                                  '项目 / 状态',
                                  '原值 → 新值',
                                  '匹配与来源',
                                  '操作',
                                ].map((label) => (
                                  <th className="p-3 font-medium" key={label}>
                                    {label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {shown
                                .slice(page * 50, (page + 1) * 50)
                                .map((row) => (
                                  <tr
                                    key={row.index}
                                    className="border-b last:border-0"
                                  >
                                    <td className="p-3">
                                      <input
                                        aria-label={`选择第 ${row.index + 1} 行 ${row.name}`}
                                        type="checkbox"
                                        disabled={!valid(row) || busy}
                                        checked={selected.includes(row.index)}
                                        onChange={(e) =>
                                          setSelected((old) =>
                                            e.target.checked
                                              ? [...old, row.index]
                                              : old.filter(
                                                  (index) =>
                                                    index !== row.index,
                                                ),
                                          )
                                        }
                                      />
                                    </td>
                                    <td className="max-w-56 p-3">
                                      <p className="break-words font-medium">
                                        {row.name || '未命名'}
                                      </p>
                                      <p
                                        className={
                                          row.action === 'error'
                                            ? 'text-rose-700'
                                            : row.action ===
                                                'needs_confirmation'
                                              ? 'text-amber-800'
                                              : 'text-muted-foreground'
                                        }
                                      >
                                        {actions[row.action]}
                                        {row.entity_id
                                          ? ` · #${row.entity_id}`
                                          : ''}
                                      </p>
                                    </td>
                                    <td className="p-3 tabular-nums">
                                      <p>
                                        {row.before
                                          ? `${text(row.before.amount_original)} ${text(row.before.currency)}`
                                          : '—'}{' '}
                                        →{' '}
                                        {row.after
                                          ? `${text(row.after.amount_original)} ${text(row.after.currency)}`
                                          : '待更正'}
                                      </p>
                                      {row.difference != null && (
                                        <p className="text-xs text-muted-foreground">
                                          差额 {row.difference}
                                        </p>
                                      )}
                                      {domain === 'cashflow' && row.after && (
                                        <p className="text-xs">
                                          {frequencyLabel(
                                            text(row.after.frequency_unit),
                                            Number(row.after.interval) || 1,
                                          )}
                                        </p>
                                      )}
                                    </td>
                                    <td className="max-w-72 p-3">
                                      <p className="text-xs text-rose-700">
                                        {row.error}
                                      </p>
                                      <details>
                                        <summary className="cursor-pointer text-xs text-muted-foreground">
                                          证据 / 匹配依据
                                        </summary>
                                        <p className="mt-2 whitespace-pre-wrap break-words text-xs">
                                          {text(row.evidence.evidence_text) ||
                                            'CSV 按已确认 ID 或成员、名称、分类、币种精确匹配。'}
                                        </p>
                                        {!!row.evidence.assumptions && (
                                          <p className="mt-2 text-xs">
                                            需核对：
                                            {text(row.evidence.assumptions)}
                                          </p>
                                        )}
                                        {row.candidates.map((candidate) => (
                                          <p
                                            className="text-xs"
                                            key={candidate.id}
                                          >
                                            #{candidate.id} {candidate.name} ·{' '}
                                            {candidate.amount_original}{' '}
                                            {candidate.currency}
                                          </p>
                                        ))}
                                        {!!row.evidence.source_file_id && (
                                          <Button
                                            variant="outline"
                                            className="mt-2 h-8 text-xs"
                                            onClick={() =>
                                              run(() => showSource(row))
                                            }
                                          >
                                            查看来源图片
                                          </Button>
                                        )}
                                      </details>
                                    </td>
                                    <td className="p-3">
                                      <Button
                                        variant="outline"
                                        disabled={
                                          busy || batch.status === 'committed'
                                        }
                                        onClick={() =>
                                          setEditing({
                                            index: row.index,
                                            record: {
                                              ...batch.records[row.index],
                                              ...(row.after ?? {}),
                                              // Editing an amount must not implicitly accept an AI-guessed ID.
                                              existing_id:
                                                row.entity_id ?? null,
                                              ...(domain === 'cashflow'
                                                ? {
                                                    status:
                                                      row.after?.status ??
                                                      batch.records[row.index]
                                                        .status ??
                                                      'active',
                                                    interval:
                                                      row.after?.interval ??
                                                      batch.records[row.index]
                                                        .interval ??
                                                      1,
                                                    note:
                                                      row.after?.note ??
                                                      batch.records[row.index]
                                                        .note ??
                                                      '',
                                                  }
                                                : {}),
                                            },
                                          })
                                        }
                                      >
                                        <Pencil className="mr-1 h-3 w-3" />
                                        更正
                                      </Button>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-muted-foreground">
                            第 {shown.length ? page + 1 : 0} /{' '}
                            {Math.ceil(shown.length / 50)} 页，共 {shown.length}{' '}
                            行
                          </p>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              disabled={page === 0}
                              onClick={() => setPage(page - 1)}
                            >
                              上一页
                            </Button>
                            <Button
                              variant="outline"
                              disabled={(page + 1) * 50 >= shown.length}
                              onClick={() => setPage(page + 1)}
                            >
                              下一页
                            </Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <Button
                            variant="outline"
                            disabled={busy || !selected.length}
                            onClick={() =>
                              run(() => downloadSelectedCSV(batch, selected))
                            }
                          >
                            导出已选 CSV
                          </Button>
                          {batch.status !== 'committed' && (
                            <>
                              <Button
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  run(async () =>
                                    acceptBatch(await previewBatch(batch.id)),
                                  )
                                }
                              >
                                重新预检
                              </Button>
                              <Button
                                disabled={busy || !selected.length}
                                onClick={() => setSubmitConfirm(true)}
                              >
                                确认更新 {selected.length} 行
                              </Button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                    {batch.status === 'committed' && (
                      <div className="space-y-3">
                        <p className="font-medium">
                          已提交：新增 {text(batch.result?.inserted)} 项，更新{' '}
                          {text(batch.result?.updated)} 项。
                        </p>
                        <details>
                          <summary className="cursor-pointer text-sm">
                            查看逐行变更审计
                          </summary>
                          {audit.data?.map((change) => (
                            <p key={change.entity_id} className="mt-2 text-sm">
                              #{change.entity_id} {text(change.after.name)}：
                              {text(change.before?.amount_original) || '新增'}{' '}
                              {text(change.before?.currency)} →{' '}
                              {text(change.after.amount_original)}{' '}
                              {text(change.after.currency)}
                            </p>
                          ))}
                          {audit.isError && (
                            <p role="alert">审计加载失败，请重试。</p>
                          )}
                        </details>
                      </div>
                    )}
                    {!!batch.result?.usage && (
                      <details className="text-xs text-muted-foreground">
                        <summary className="cursor-pointer">模型与用量</summary>
                        <p>
                          {text(batch.result.provider)} ·{' '}
                          {text(batch.result.model)}
                        </p>
                        <pre className="mt-2 overflow-x-auto">
                          {JSON.stringify(batch.result.usage, null, 2)}
                        </pre>
                      </details>
                    )}
                    {batch.source === 'ai' && (
                      <Button
                        variant="outline"
                        disabled={busy || batch.status === 'recognizing'}
                        onClick={() => {
                          if (
                            window.confirm(
                              '清除本批次保留的原图？提取草稿和变更审计仍会保留。',
                            )
                          )
                            void run(async () => {
                              await clearSourceImages(batch.id);
                              setNotice(
                                '服务器保留的原图已清除。当前页面临时预览关闭后释放。',
                              );
                            });
                        }}
                      >
                        清除保留原图
                      </Button>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
      <Dialog
        open={!!editing}
        side="right"
        title="更正导入候选"
        description="显式选择目标或新增，核对金额、币种与来源后重新预检。"
        onClose={closeEditor}
        footer={
          <>
            <Button variant="outline" onClick={closeEditor}>
              取消
            </Button>
            <Button disabled={busy} onClick={() => run(saveEdit)}>
              保存并重新预检
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}
          <label className="block space-y-1 text-sm">
            匹配目标
            <Select
              value={
                record.force_insert
                  ? 'new'
                  : text(
                      record.existing_id || record.holding_id || record.item_id,
                    )
              }
              onChange={(e) => chooseTarget(e.target.value)}
              options={[
                { value: '', label: '按名称、成员、分类、币种匹配' },
                { value: 'new', label: '明确作为新增' },
                ...targets.map((item) => ({
                  value: item.id,
                  label: `#${item.id} ${item.name} · ${item.currency}`,
                })),
              ]}
            />
          </label>
          <label className="block space-y-1 text-sm">
            名称
            <Input
              value={text(record.name)}
              onChange={(e) => patchRecord('name', e.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            成员
            <Select
              value={text(record.member_id)}
              onChange={(e) => patchRecord('member_id', Number(e.target.value))}
              options={[
                { value: '', label: '请选择成员' },
                ...(members.data?.map((member) => ({
                  value: member.id,
                  label: member.name,
                })) ?? []),
              ]}
            />
          </label>
          <label className="block space-y-1 text-sm">
            {domain === 'assets' ? '类型' : '方向'}
            <Select
              value={text(domain === 'assets' ? record.type : record.direction)}
              onChange={(e) =>
                patchRecord(
                  domain === 'assets' ? 'type' : 'direction',
                  e.target.value,
                )
              }
              options={
                domain === 'assets'
                  ? [
                      { value: 'asset', label: '资产' },
                      { value: 'liability', label: '负债' },
                    ]
                  : [
                      { value: 'income', label: '收入' },
                      { value: 'expense', label: '支出' },
                    ]
              }
            />
          </label>
          <label className="block space-y-1 text-sm">
            分类
            <Select
              value={text(
                domain === 'assets'
                  ? record.category_l3_id
                  : record.category_id,
              )}
              onChange={(e) =>
                patchRecord(
                  domain === 'assets' ? 'category_l3_id' : 'category_id',
                  Number(e.target.value),
                )
              }
              options={[
                { value: '', label: '请选择分类' },
                ...(domain === 'assets'
                  ? (assetCategories.data ?? [])
                      .filter((item) => item.type === record.type)
                      .map((item) => ({ value: item.id, label: item.label }))
                  : (cfCategories.data ?? [])
                      .filter((item) => item.direction === record.direction)
                      .map((item) => ({ value: item.id, label: item.name }))),
              ]}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm">
              原币金额
              <Input
                inputMode="decimal"
                value={text(record.amount_original)}
                onChange={(e) => patchRecord('amount_original', e.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm">
              币种
              <Input
                value={text(record.currency)}
                maxLength={10}
                onChange={(e) =>
                  patchRecord('currency', e.target.value.toUpperCase())
                }
              />
            </label>
          </div>
          {domain === 'assets' ? (
            <label className="block space-y-1 text-sm">
              目标占比 (%)
              <Input
                inputMode="decimal"
                value={text(record.target_ratio)}
                onChange={(e) => patchRecord('target_ratio', e.target.value)}
              />
            </label>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-sm">
                  频率
                  <Select
                    value={text(record.frequency_unit)}
                    onChange={(e) =>
                      patchRecord('frequency_unit', e.target.value)
                    }
                    options={[
                      { value: '', label: '请确认频率' },
                      { value: 'day', label: '天' },
                      { value: 'week', label: '周' },
                      { value: 'month', label: '月' },
                      { value: 'year', label: '年' },
                      { value: 'once', label: '单次（不均摊）' },
                    ]}
                  />
                </label>
                <label className="space-y-1 text-sm">
                  每几个单位
                  <Input
                    type="number"
                    min={1}
                    value={text(record.interval) || '1'}
                    onChange={(e) =>
                      patchRecord('interval', Number(e.target.value))
                    }
                  />
                </label>
              </div>
              {record.frequency_unit === 'once' && (
                <label className="block space-y-1 text-sm">
                  单次日期
                  <Input
                    type="date"
                    value={text(record.one_off_date)}
                    onChange={(e) =>
                      patchRecord('one_off_date', e.target.value)
                    }
                  />
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-sm">
                  可选生效日
                  <Input
                    type="date"
                    value={text(record.effective_from)}
                    onChange={(e) =>
                      patchRecord('effective_from', e.target.value || null)
                    }
                  />
                </label>
                <label className="space-y-1 text-sm">
                  可选结束日
                  <Input
                    type="date"
                    value={text(record.effective_to)}
                    onChange={(e) =>
                      patchRecord('effective_to', e.target.value || null)
                    }
                  />
                </label>
              </div>
              <label className="block space-y-1 text-sm">
                备注
                <Input
                  value={text(record.note)}
                  onChange={(e) => patchRecord('note', e.target.value)}
                />
              </label>
              <label className="block space-y-1 text-sm">
                状态
                <Select
                  value={text(record.status) || 'active'}
                  onChange={(e) => patchRecord('status', e.target.value)}
                  options={[
                    { value: 'active', label: '启用' },
                    { value: 'paused', label: '暂停' },
                    { value: 'ended', label: '已结束' },
                  ]}
                />
              </label>
            </>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input
              className="mt-1"
              type="checkbox"
              checked={record.currency_change_confirmed === true}
              onChange={(e) =>
                patchRecord('currency_change_confirmed', e.target.checked)
              }
            />
            若目标币种发生变化，我确认本次金额为新币种原值（不自动换算）。
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              className="mt-1"
              type="checkbox"
              checked={record.evidence_confirmed === true}
              onChange={(e) =>
                patchRecord('evidence_confirmed', e.target.checked)
              }
            />
            已核对来源口径、观察日期和重复信息。
          </label>
          <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
            {text(record.evidence_text)} {text(record.assumptions)}
          </p>
        </div>
      </Dialog>
      <Dialog
        open={!!sourceURL}
        title={sourceTitle || '来源图片'}
        onClose={closeSource}
      >
        <img
          src={sourceURL}
          alt="导入来源证据"
          className="w-full object-contain"
        />
      </Dialog>
      <Dialog
        open={submitConfirm}
        title="确认更新账本"
        description={`本次仅提交已选 ${selected.length} 行；全部选中行在同一事务内更新，任意冲突都会回滚。未出现或未勾选条目保持不变。`}
        onClose={closeConfirm}
        footer={
          <>
            <Button variant="outline" onClick={closeConfirm}>
              继续核对
            </Button>
            <Button disabled={busy} onClick={() => run(submit)}>
              {busy ? '正在提交…' : '确认提交'}
            </Button>
          </>
        }
      >
        {error && (
          <p role="alert" className="mb-3 text-sm text-rose-700">
            {error}
          </p>
        )}
        <p className="text-sm">
          请确认币种、金额与匹配目标均正确。此操作不会把现金流估算自动计入资产余额。
        </p>
      </Dialog>
    </div>
  );
}
