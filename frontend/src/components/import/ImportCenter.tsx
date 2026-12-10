import { importsCopy } from '../../content/importsCopy';
import { agentCopy } from '../../content/agentCopy';
import { AgentDraftQueue } from './AgentDraftQueue';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, FileUp, ImagePlus, Loader2, Pencil, X } from 'lucide-react';
import { PageHeader } from '../layout/PageHeader';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/cn';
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
import { invalidateAllHoldingDependentQueries, queryKeys } from '../../services/holdingRelatedQueries';
import { fetchSettings } from '../../services/settings';
import { triggerDownload } from '../../services/migration';
import { formatError } from '../../utils/formatError';
import { businessDate, formatUtcDateTime } from '../../utils/format';
import type { CategoryNode } from '../../types';
import { importConsentKey } from './importConsent';

const actions: Record<string, string> = {
  insert: importsCopy.insert,
  update: importsCopy.update,
  unchanged: importsCopy.unchanged,
  needs_confirmation: importsCopy.needsConfirmation,
  error: importsCopy.error,
};
const statuses: Record<string, string> = {
  recognizing: importsCopy.recognizing,
  draft: importsCopy.draft,
  previewed: importsCopy.previewed,
  committed: importsCopy.committed,
  failed: importsCopy.failed,
  interrupted: importsCopy.interrupted,
  cancelled: importsCopy.cancelled,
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
  const [params] = useSearchParams();
  const id = params.get('batch');
  return id !== null ? <LinkedAgentDraft key={id} id={id} legacyPanel={legacyPanel}/>
    : <ImportWorkspace legacyPanel={legacyPanel}/>;
}

function LinkedAgentDraft({id,legacyPanel}:{id:string;legacyPanel:ReactNode}) {
  const allowedId = /^[a-zA-Z0-9_-]{1,100}$/.test(id);
  const linked = useQuery({queryKey:['agent-review',id],queryFn:()=>fetchImportBatch(id),enabled:allowedId,staleTime:0});
  if (allowedId && linked.data?.source === 'agent' && !linked.isFetching && !linked.isError)
    return <ImportWorkspace legacyPanel={legacyPanel} linkedDraft={linked.data}/>;
  return <div className="space-y-4">
    <PageHeader title={importsCopy.title} description={agentCopy.queueHelp}/>
    {allowedId && (linked.isLoading || linked.isFetching) ? <p role="status">{agentCopy.loadingDraft}</p>
      : <p role="alert" className="text-sm text-negative">{linked.isError ? formatError(linked.error) : agentCopy.badLink}</p>}
    <Link className="text-sm text-primary underline" to="/import">{agentCopy.queueBack}</Link>
  </div>;
}

type ImportTab = 'agent' | 'ai' | 'csv' | 'logs';
function ImportWorkspace({ legacyPanel, linkedDraft }: { legacyPanel: ReactNode; linkedDraft?:ImportBatch }) {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const domain = linkedDraft?.domain ?? (params.get('domain') === 'cashflow' ? 'cashflow' : 'assets');
  const view = params.get('view');
  const tab:ImportTab = linkedDraft ? 'agent' : (view === 'csv' || view === 'logs' || view === 'ai' ? view : 'agent');
  const [legacyCSV, setLegacyCSV] = useState(false);
  const [providerId, setProviderId] = useState('');
  const [memberIds, setMemberIds] = useState<number[] | null>(null);
  const settings = useQuery({ queryKey: queryKeys.settings.all(), queryFn: fetchSettings });
  const [observationOverride, setObservedAt] = useState<string | null>(null);
  const [openedAt] = useState(() => new Date());
  const observedAt = observationOverride ?? (settings.data?.timezone ? businessDate(settings.data.timezone, openedAt) : '');
  const [instructions, setInstructions] = useState('');
  const [aggregation, setAggregation] = useState('individual');
  const [retain, setRetain] = useState(false);
  const [consent, setConsent] = useState('');
  const [images, setImages] = useState<ImageSource[]>([]);
  const urls = useRef(new Set<string>());
  const [csv, setCSV] = useState<File | null>(null);
  const [activeBatch, setBatch] = useState<ImportBatch | null>(linkedDraft ?? null);
  // URL back/forward can change the domain independently of the select.
  // Never offer corrections or confirm buttons for a different workflow.
  const batch = activeBatch?.domain === domain && (tab === activeBatch.source || (tab === 'csv' && activeBatch.source === 'manual')) ? activeBatch : null;
  const [selected, setSelected] = useState<number[]>(() => linkedDraft?.status === 'committed' && Array.isArray(linkedDraft.result?.selected_indexes)
    ? linkedDraft.result.selected_indexes.filter((i):i is number=>Number.isInteger(i)) : []);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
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
        : next.source === 'ai' || next.source === 'agent' ? [] : (next.preview?.rows.filter(valid).map((row) => row.index) ?? []),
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
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      await client.invalidateQueries({ queryKey: ['import-batches'] });
    } catch (e) {
      setError(formatError(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  function switchDomain(next: string) {
    if (batch?.status === 'recognizing' || busy) return;
    setParams({ domain: next, view:tab });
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
      setError(importsCopy.invalidImage);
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
      setError(importsCopy.maxImages);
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
    if (!provider || !approved || !chosenMembers.length || !observedAt)
      throw new Error(importsCopy.authorize);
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
      setNotice(importsCopy.sourceExplanation);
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
      importsCopy.commitSummary(result.inserted, result.updated, result.skipped),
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
  const importStep = batch?.status === 'committed' ? 2 : batch?.preview || batch?.status === 'draft' ? 1 : 0;
  const shown = rows.filter((row) => filter === 'all' || row.action === filter);
  const record = editing?.record ?? {};
  const targets = (domain === 'assets' ? holdings.data : cashflows.data) ?? [];
  return (
    <div className="space-y-6">
      <PageHeader
        title={importsCopy.title}
        description={importsCopy.description}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="ledger-segments ledger-view-nav"
          role="group"
          aria-label={importsCopy.entryMode}
        >
          {(
            [
              ['ai', importsCopy.ai],
              ['agent', importsCopy.agentDrafts],
              ['csv', importsCopy.csv],
              ['logs', importsCopy.logs],
            ] as const
          ).map(([value, label]) => (
            <button
              type="button"
              className="ledger-segment disabled:cursor-not-allowed disabled:opacity-50"
              key={value}
              disabled={busy}
              aria-pressed={tab === value}
              onClick={() => {
                setParams({ domain, view:value });
                setError(''); setNotice('');
                setLegacyCSV(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {tab !== 'agent' && <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">{importsCopy.domain}<Select
            aria-label={importsCopy.domain}
            value={domain}
            disabled={busy || batch?.status === 'recognizing'}
            onChange={(e) => switchDomain(e.target.value)}
            options={[
              { value: 'assets', label: importsCopy.assets },
              { value: 'cashflow', label: importsCopy.cashflowEstimate },
            ]}
          />
        </label>}
      </div>
      {(tab === 'ai' || (tab === 'csv' && !legacyCSV) || linkedDraft) && (
        <ol aria-label={importsCopy.progress} className="ledger-well flex flex-wrap gap-x-4 gap-y-2 p-2.5 sm:px-3.5">
          {[tab === 'csv' ? importsCopy.uploadCsv : importsCopy.prepare, importsCopy.reviewStage, importsCopy.commitStage].map((label, index) => (
            <li key={label} aria-current={index === importStep ? 'step' : undefined}
              className={cn('flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold',
                index === importStep ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}>
              <span aria-hidden="true" className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md font-mono text-[11px]',
                index < importStep ? 'bg-positive-tint text-positive' : 'bg-card text-foreground')}>
                {index < importStep ? <Check size={13} /> : index + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-negative/30 bg-negative-tint p-4 text-sm text-negative"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-positive/30 bg-positive-tint p-4 text-sm text-positive"
        >
          {notice}
        </p>
      )}
      {tab === 'csv' && domain === 'assets' ? (
        <div className="flex flex-wrap items-center justify-between gap-3" role="group" aria-label={importsCopy.csvMode}>
          <p className="text-sm text-muted-foreground">
            {legacyCSV ? importsCopy.legacyMode : importsCopy.currentMode}
          </p>
          <Button
            variant="outline"
            disabled={busy || batch?.status === 'recognizing'}
            aria-pressed={legacyCSV}
            onClick={() => setLegacyCSV(!legacyCSV)}
          >
            {legacyCSV ? importsCopy.currentCsv : importsCopy.legacyOption}
          </Button>
        </div>
      ) : null}
      {tab === 'csv' && domain === 'assets' && legacyCSV ? (
        legacyPanel
      ) : tab === 'logs' ? (
        <Card>
          <CardHeader>
            <CardTitle>{importsCopy.recent}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {logs.isLoading ? (
              <p>{importsCopy.loading}</p>
            ) : logs.isError ? (
              <p role="alert">{formatError(logs.error)}</p>
            ) : !logs.data?.length ? (
              <p className="text-muted-foreground">{importsCopy.noBatches}</p>
            ) : (
              logs.data.map((item) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
                  key={item.id}
                >
                  <div>
                    <p className="font-medium">
                      {item.domain === 'assets' ? importsCopy.assets : importsCopy.cashflow} ·{' '}
                      {item.source === 'ai' ? 'AI' : item.source.toUpperCase()}{' '}
                      · {statuses[item.status] ?? item.status}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatUtcDateTime(item.created_at, settings.data?.timezone)} ·{' '}
                      {item.filename}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        if (item.source === 'agent') {setParams({ batch:item.id }); return;}
                        const loaded = await fetchImportBatch(item.id);
                        setParams({ domain: loaded.domain, view:loaded.source === 'ai' ? 'ai' : 'csv' });
                        acceptBatch(loaded);
                        setLegacyCSV(false);
                      })
                    }
                  >{importsCopy.resume}</Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          {tab === 'agent' ? (linkedDraft ? <Link className="text-sm text-primary underline" to="/import">{agentCopy.queueBack}</Link> : <AgentDraftQueue timezone={settings.data?.timezone}/>) : <Card>
            <CardHeader>
              <CardTitle>
                {tab === 'ai' ? importsCopy.prepare : importsCopy.uploadCsv}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {tab === 'csv' ? (
                <>
                  <p className="text-sm text-muted-foreground">{importsCopy.csvInstructions}</p>
                  <div className="ledger-upload-well bg-hatch-subtle rounded-xl border border-dashed border-input bg-surface-subtle p-4">
                    <label htmlFor="import-csv" className="mb-2 flex items-center gap-2.5 text-sm font-semibold">
                      <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-lg border border-border/70 bg-card text-accent-foreground"><FileUp size={17} /></span>
                      {importsCopy.chooseCsv}
                    </label>
                    <Input
                      id="import-csv"
                      type="file"
                      accept=".csv,text/csv"
                      disabled={busy || batch?.status === 'recognizing'}
                      onChange={(e) => {
                        setCSV(e.target.files?.[0] ?? null);
                        setBatch(null);
                        setSelected([]);
                        setError('');
                        setNotice('');
                      }}
                      className="max-w-md"
                    />
                    {csv && <div className="mt-2"><Badge variant="subtle" className="whitespace-normal break-all">{csv.name}</Badge></div>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button variant="outline" onClick={template}>{importsCopy.downloadTemplate}</Button>
                    <Button
                      disabled={!csv || busy}
                      onClick={() =>
                        run(async () =>
                          acceptBatch(await importCSVBatch(csv!, domain)),
                        )
                      }
                    >
                      <FileUp className="mr-2 h-4 w-4" />{importsCopy.preflight}</Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-1 text-sm">{importsCopy.provider}<Select
                        aria-label={importsCopy.provider}
                        value={provider?.id ?? ''}
                        onChange={(e) => {
                          setProviderId(e.target.value);
                          setConsent('');
                        }}
                        options={
                          providers.data?.map((item) => ({
                            value: item.id,
                            label: `${item.name} · ${item.model === '__select_model__' ? importsCopy.pendingModel : item.model}`,
                          })) ?? []
                        }
                      />
                    </label>
                    <label className="space-y-1 text-sm">{importsCopy.observationDate}<Input
                        type="date"
                        value={observedAt}
                        onChange={(e) => setObservedAt(e.target.value)}
                      />
                      {settings.isError && !observedAt && <span className="text-xs text-destructive">{importsCopy.unknownTimezone}</span>}
                    </label>
                  </div>
                  {providers.isLoading ? (
                    <p className="text-sm text-muted-foreground">{importsCopy.loadingProviders}</p>
                  ) : providers.isError ? (
                    <p role="alert" className="text-sm text-negative">{importsCopy.providersError}{formatError(providers.error)}{importsCopy.retryProviders}</p>
                  ) : !provider ? (
                    <p className="text-sm">{importsCopy.noProviders}<Link className="text-primary underline" to="/settings">{importsCopy.goSettings}</Link>{importsCopy.configureHelp}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground break-all">
                      {provider.base_url} ·{' '}
                      {provider.image_verified
                        ? importsCopy.imageVerified
                        : importsCopy.textOnly}{' '}
                      ·{' '}
                      <Link className="text-primary underline" to="/settings">{importsCopy.manageProviders}</Link>
                    </p>
                  )}
                  <fieldset className="flex flex-wrap gap-3">
                    <legend className="mb-2 text-sm">{importsCopy.memberScope}</legend>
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
                  <div className="ledger-upload-well bg-hatch-subtle rounded-xl border border-dashed border-input bg-surface-subtle p-4">
                    <label className="block text-sm font-semibold">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border/70 bg-card text-accent-foreground"><ImagePlus size={17} /></span>
                        {importsCopy.uploadImages}
                      </span>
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
                            className="relative min-w-0 rounded-xl border border-border/70 bg-card p-2"
                          >
                            <img
                              src={image.url}
                              alt={importsCopy.imageLabel(index + 1)}
                              className="h-24 w-full object-contain"
                            />
                            <p
                              className="mt-1 truncate rounded-md bg-surface-subtle px-1.5 py-1 text-xs text-muted-foreground"
                              title={image.file.name}
                            >
                              {image.file.name}
                            </p>
                            <Button
                              variant="outline"
                              className="absolute right-1 top-1 h-7 w-7 p-1"
                              aria-label={importsCopy.removeImage(image.file.name)}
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
                  <label className="block space-y-1 text-sm">{importsCopy.instructions}<textarea
                      className="min-h-28 w-full rounded-lg border bg-card p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      maxLength={12000}
                      value={instructions}
                      placeholder={
                        domain === 'assets'
                          ? importsCopy.assetExample
                          : importsCopy.cashflowExample
                      }
                      onChange={(e) => {
                        setInstructions(e.target.value);
                        setConsent('');
                      }}
                    />
                  </label>
                  {domain === 'assets' && (
                    <label className="block max-w-md space-y-1 text-sm">{importsCopy.aggregation}<Select
                        value={aggregation}
                        onChange={(e) => setAggregation(e.target.value)}
                        options={[
                          {
                            value: 'individual',
                            label: importsCopy.perAccount,
                          },
                          {
                            value: 'security',
                            label: importsCopy.perSecurity,
                          },
                          {
                            value: 'category',
                            label: importsCopy.grouped,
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
                    />{importsCopy.retainImages}</label>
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
                      />{importsCopy.consent(provider?.name ?? importsCopy.providerFallback)}</label>
                  </div>
                  <Button
                    disabled={
                      busy ||
                      batch?.status === 'recognizing' ||
                      !provider ||
                      !approved ||
                      !observedAt ||
                      !chosenMembers.length ||
                      (!instructions.trim() && !images.length) ||
                      (!provider.image_verified && images.length > 0)
                    }
                    onClick={() => run(startAI)}
                  >
                    {busy ? (
                      <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" />
                    ) : null}{importsCopy.generateDraft}</Button>
                </>
              )}
            </CardContent>
          </Card>}
          {batch && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle>
                    {batch.source === 'agent' ? (batch.status === 'committed' ? agentCopy.receiptTitle : agentCopy.reviewTitle) : (statuses[batch.status] ?? batch.status)}
                  </CardTitle>
                  <span className="text-xs text-muted-foreground">{importsCopy.version}{batch.revision}{importsCopy.batchId}{batch.id.slice(0, 8)}
                  </span>
                </div>
                {batch.source === 'agent' && <p className="break-words text-sm text-muted-foreground">
                  {batch.filename} · {batch.domain === 'cashflow' ? importsCopy.cashflowEstimate : importsCopy.assets}
                </p>}
              </CardHeader>
              <CardContent className="space-y-4">
                {progress.isError && (
                  <p role="alert" className="text-sm text-negative">{importsCopy.pollFailure}</p>
                )}
                {batch.status === 'recognizing' ? (
                  <div
                    role="status"
                    className="flex flex-wrap items-center gap-3"
                  >
                    <Loader2 className="h-5 w-5 motion-safe:animate-spin" />
                    <p>{importsCopy.recognitionPending}</p>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await cancelRecognition(batch.id);
                          acceptBatch(await fetchImportBatch(batch.id));
                          setNotice(
                            importsCopy.cancelFeedback,
                          );
                        })
                      }
                    >{importsCopy.cancelJob}</Button>
                  </div>
                ) : (
                  <>
                    {batch.error && (
                      <p role="alert" className="text-sm text-negative">
                        {batch.error}{importsCopy.retryUpload}</p>
                    )}
                    {batch.status === 'draft' && (
                      <>
                        <p className="text-sm">{importsCopy.extracted(batch.records.length)}</p>
                        <Button
                          disabled={busy}
                          onClick={() =>
                            run(async () =>
                              acceptBatch(await previewBatch(batch.id)),
                            )
                          }
                        >{importsCopy.previewChanges}</Button>
                      </>
                    )}
                    {batch.preview && (
                      <>
                        <p className="text-sm text-muted-foreground">{importsCopy.previewHelp}</p>
                        {(batch.source === 'ai' || batch.source === 'agent') && batch.status !== 'committed' && <p className="text-sm">{importsCopy.selectAfterReview}</p>}
                        {Array.isArray(batch.result?.account_checks) && batch.result.account_checks.length > 0 && (
                          <details className="text-sm"><summary>{importsCopy.reconcile}</summary>
                            {batch.result.account_checks.filter((v): v is string => typeof v === 'string').map((line,i) => <p key={i}>{line}</p>)}
                          </details>
                        )}
                        {!!batch.preview.unmatched?.length && (
                          <details className="text-sm"><summary>{importsCopy.unmatched} · {batch.preview.unmatched.length}</summary>
                            <p>{batch.preview.unmatched.join('；')}</p>
                          </details>
                        )}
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
                            aria-label={importsCopy.actionFilter}
                            className="max-w-40"
                            value={filter}
                            onChange={(e) => {
                              setFilter(e.target.value);
                              setPage(0);
                            }}
                            options={[
                              { value: 'all', label: importsCopy.allRecords },
                              ...Object.entries(actions).map(
                                ([value, label]) => ({ value, label }),
                              ),
                            ]}
                          />
                          <Button
                            variant="outline"
                            disabled={busy || (batch.source === 'agent' && batch.status === 'committed')}
                            onClick={() =>
                              setSelected(
                                rows.filter(valid).map((row) => row.index),
                              )
                            }
                          >{importsCopy.selectValid}</Button>
                          <Button
                            variant="outline"
                            disabled={busy || (batch.source === 'agent' && batch.status === 'committed')}
                            onClick={() => setSelected([])}
                          >{importsCopy.clearSelection}</Button>
                          <span className="text-sm">{importsCopy.selected}{selected.length} / {rows.length}
                          </span>
                        </div>
                        <div className="overflow-x-auto rounded-xl border border-border/75">
                          <table className="w-full min-w-[860px] text-left text-sm tabular-nums">
                            <thead className="border-b border-border/70 bg-surface-strong text-muted-foreground">
                              <tr>
                                {[
                                  importsCopy.pick,
                                  importsCopy.itemStatus,
                                  importsCopy.beforeAfter,
                                  importsCopy.matchSource,
                                  importsCopy.actions,
                                ].map((label) => (
                                  <th scope="col" className="p-3 text-xs font-semibold" key={label}>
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
                                    className="border-b border-border/65 last:border-0 hover:bg-surface-subtle"
                                  >
                                    <td className="p-3">
                                      <input
                                        aria-label={importsCopy.rowLabel(row.index + 1, row.name)}
                                        type="checkbox"
                                        disabled={!valid(row) || busy || (batch.source === 'agent' && batch.status === 'committed')}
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
                                        {row.name || importsCopy.unnamed}
                                      </p>
                                      <p
                                        className={
                                          row.action === 'error'
                                            ? 'text-negative'
                                            : row.action ===
                                                'needs_confirmation'
                                              ? 'text-warning'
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
                                          : importsCopy.revise}
                                      </p>
                                      {row.difference != null && (
                                        <p className="text-xs text-muted-foreground">{importsCopy.difference}{row.difference}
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
                                      {row.cashflow_impact && (['month','week'] as const).map(grain=>{
                                        const imp=row.cashflow_impact!, values=imp[grain];
                                        return <p key={grain} className="mt-1 text-xs text-muted-foreground">
                                          {grain === 'month' ? agentCopy.activeMonth : agentCopy.activeWeek}：{values.before === null ? agentCopy.notAllocated : values.before+' '+(imp.before_currency ?? '')} → {values.after === null ? agentCopy.notAllocated : values.after+' '+imp.after_currency}
                                        </p>;
                                      })}
                                      {row.rollover && <p className="mt-1 max-w-prose text-xs">{agentCopy.rollover(row.rollover.old_effective_to,row.rollover.effective_from)}</p>}
                                    </td>
                                    <td className="max-w-72 p-3">
                                      <p className="text-xs text-negative">
                                        {row.error}
                                      </p>
                                      <details>
                                        <summary className="cursor-pointer text-xs text-muted-foreground">{importsCopy.evidence}</summary>
                                        <p className="mt-2 whitespace-pre-wrap break-words text-xs">
                                          {row.evidence.source_amount != null && <span className="block">{importsCopy.sourceBalance}{text(row.evidence.account_label)} {text(row.evidence.source_amount)} {text(row.evidence.source_currency)}</span>}
                                          {text(row.evidence.evidence_text) ||
                                            importsCopy.matchingRule}
                                        </p>
                                        {!!row.evidence.assumptions && (
                                          <p className="mt-2 text-xs">{importsCopy.needsReview}{text(row.evidence.assumptions)}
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
                                        {batch.source === 'ai' && !!row.evidence.source_file_id && (
                                          <Button
                                            variant="outline"
                                            className="mt-2 h-8 text-xs"
                                            onClick={() =>
                                              run(() => showSource(row))
                                            }
                                          >{importsCopy.sourceImage}</Button>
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
                                              ...row.after,
                                              // Editing an amount must not implicitly accept an AI-guessed ID.
                                              existing_id:
                                                batch.records[row.index]._components && !batch.records[row.index].match_confirmed
                                                  ? null : row.entity_id ?? null,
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
                                        <Pencil className="mr-1 h-3 w-3" />{importsCopy.correct}</Button>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-muted-foreground">{importsCopy.pageSummary(shown.length ? page + 1 : 0, Math.ceil(shown.length / 50), shown.length)}</p>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              disabled={page === 0}
                              onClick={() => setPage(page - 1)}
                            >{importsCopy.previous}</Button>
                            <Button
                              variant="outline"
                              disabled={(page + 1) * 50 >= shown.length}
                              onClick={() => setPage(page + 1)}
                            >{importsCopy.next}</Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <Button
                            variant="outline"
                            disabled={busy || !selected.length}
                            onClick={() =>
                              run(() => downloadSelectedCSV(batch, selected))
                            }
                          >{importsCopy.exportCsv}</Button>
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
                              >{importsCopy.previewAgain}</Button>
                              <Button
                                disabled={busy || !selected.length}
                                onClick={() => setSubmitConfirm(true)}
                              >{importsCopy.confirmUpdate(selected.length)}</Button>
                            </>
                          )}
                        </div>
                      </>
                    )}
                    {batch.status === 'committed' && (
                      <div className="space-y-3">
                        <p className="font-medium">{importsCopy.committedSummary(text(batch.result?.inserted), text(batch.result?.updated))}</p>
                        <details>
                          <summary className="cursor-pointer text-sm">{importsCopy.audit}</summary>
                          {audit.data?.map((change) => (
                            <p key={change.entity_id} className="mt-2 text-sm">
                              #{change.entity_id} {text(change.after.name)}：
                              {text(change.before?.amount_original) || importsCopy.insert}{' '}
                              {text(change.before?.currency)} →{' '}
                              {text(change.after.amount_original)}{' '}
                              {text(change.after.currency)}
                            </p>
                          ))}
                          {audit.isError && (
                            <p role="alert">{importsCopy.auditFailed}</p>
                          )}
                        </details>
                      </div>
                    )}
                    {!!batch.result?.usage && (
                      <details className="text-xs text-muted-foreground">
                        <summary className="cursor-pointer">{importsCopy.modelUsage}</summary>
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
                              importsCopy.eraseImages,
                            )
                          )
                            void run(async () => {
                              await clearSourceImages(batch.id);
                              setNotice(
                                importsCopy.erasedImages,
                              );
                            });
                        }}
                      >{importsCopy.clearImages}</Button>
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
        title={importsCopy.editRecord}
        description={importsCopy.editDescription}
        onClose={closeEditor}
        footer={
          <>
            <Button variant="outline" onClick={closeEditor}>{importsCopy.cancel}</Button>
            <Button disabled={busy} onClick={() => run(saveEdit)}>{importsCopy.saveReview}</Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && (
            <p role="alert" className="text-sm text-negative">
              {error}
            </p>
          )}
          <label className="block space-y-1 text-sm">{importsCopy.target}<Select
              value={
                record.force_insert
                  ? 'new'
                  : text(
                      record.existing_id || record.holding_id || record.item_id,
                    )
              }
              onChange={(e) => chooseTarget(e.target.value)}
              options={[
                { value: '', label: importsCopy.matchAutomatically },
                { value: 'new', label: importsCopy.newRecord },
                ...targets.map((item) => ({
                  value: item.id,
                  label: `#${item.id} ${item.name} · ${item.currency}`,
                })),
              ]}
            />
          </label>
          <label className="block space-y-1 text-sm">{importsCopy.name}<Input
              value={text(record.name)}
              onChange={(e) => patchRecord('name', e.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">{importsCopy.member}<Select
              value={text(record.member_id)}
              onChange={(e) => patchRecord('member_id', Number(e.target.value))}
              options={[
                { value: '', label: importsCopy.chooseMember },
                ...(members.data?.map((member) => ({
                  value: member.id,
                  label: member.name,
                })) ?? []),
              ]}
            />
          </label>
          <label className="block space-y-1 text-sm">
            {domain === 'assets' ? importsCopy.kind : importsCopy.direction}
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
                      { value: 'asset', label: importsCopy.asset },
                      { value: 'liability', label: importsCopy.liability },
                    ]
                  : [
                      { value: 'income', label: importsCopy.income },
                      { value: 'expense', label: importsCopy.expense },
                    ]
              }
            />
          </label>
          <label className="block space-y-1 text-sm">{importsCopy.category}<Select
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
                { value: '', label: importsCopy.chooseCategory },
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
            <label className="space-y-1 text-sm">{importsCopy.originalAmount}<Input
                inputMode="decimal"
                value={text(record.amount_original)}
                onChange={(e) => patchRecord('amount_original', e.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm">{importsCopy.currency}<Input
                value={text(record.currency)}
                maxLength={10}
                onChange={(e) =>
                  patchRecord('currency', e.target.value.toUpperCase())
                }
              />
            </label>
          </div>
          {domain === 'assets' ? (
            <label className="block space-y-1 text-sm">{importsCopy.targetPercent}<Input
                inputMode="decimal"
                value={text(record.target_ratio)}
                onChange={(e) => patchRecord('target_ratio', e.target.value)}
              />
            </label>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-sm">{importsCopy.frequency}<Select
                    value={text(record.frequency_unit)}
                    onChange={(e) =>
                      patchRecord('frequency_unit', e.target.value)
                    }
                    options={[
                      { value: '', label: importsCopy.confirmFrequency },
                      { value: 'day', label: importsCopy.day },
                      { value: 'week', label: importsCopy.week },
                      { value: 'month', label: importsCopy.month },
                      { value: 'year', label: importsCopy.year },
                      { value: 'once', label: importsCopy.once },
                    ]}
                  />
                </label>
                <label className="space-y-1 text-sm">{importsCopy.interval}<Input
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
                <label className="block space-y-1 text-sm">{importsCopy.onceDate}<Input
                    type="date"
                    value={text(record.one_off_date)}
                    onChange={(e) =>
                      patchRecord('one_off_date', e.target.value)
                    }
                  />
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-sm">{importsCopy.effectiveFrom}<Input
                    type="date"
                    value={text(record.effective_from)}
                    onChange={(e) =>
                      patchRecord('effective_from', e.target.value || null)
                    }
                  />
                </label>
                <label className="space-y-1 text-sm">{importsCopy.effectiveTo}<Input
                    type="date"
                    value={text(record.effective_to)}
                    onChange={(e) =>
                      patchRecord('effective_to', e.target.value || null)
                    }
                  />
                </label>
              </div>
              <label className="block space-y-1 text-sm">{importsCopy.note}<Input
                  value={text(record.note)}
                  onChange={(e) => patchRecord('note', e.target.value)}
                />
              </label>
              <label className="block space-y-1 text-sm">{importsCopy.status}<Select
                  value={text(record.status) || 'active'}
                  onChange={(e) => patchRecord('status', e.target.value)}
                  options={[
                    { value: 'active', label: importsCopy.active },
                    { value: 'paused', label: importsCopy.paused },
                    { value: 'ended', label: importsCopy.ended },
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
            />{importsCopy.confirmCurrency}</label>
          <label className="flex items-start gap-2 text-sm">
            <input
              className="mt-1"
              type="checkbox"
              checked={record.evidence_confirmed === true}
              onChange={(e) =>
                patchRecord('evidence_confirmed', e.target.checked)
              }
            />{importsCopy.confirmEvidence}</label>
          {editing && batch?.preview?.rows[editing.index]?.coverage_token && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox"
                checked={record.coverage_confirmation === batch.preview.rows[editing.index].coverage_token}
                onChange={e => patchRecord('coverage_confirmation', e.target.checked ? batch.preview?.rows[editing.index].coverage_token : null)} />
              {importsCopy.confirmCoverage}
            </label>
          )}
          {(batch?.source === 'ai' || batch?.source === 'agent') && domain === 'assets' && (
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={record.omit === true} onChange={e => patchRecord('omit', e.target.checked)} />
              {importsCopy.omitRow}
            </label>
          )}
          <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
            {text(record.evidence_text)} {text(record.assumptions)}
          </p>
        </div>
      </Dialog>
      <Dialog
        open={!!sourceURL}
        title={sourceTitle || importsCopy.source}
        onClose={closeSource}
      >
        <img
          src={sourceURL}
          alt={importsCopy.evidenceImage}
          className="w-full object-contain"
        />
      </Dialog>
      <Dialog
        open={submitConfirm}
        title={importsCopy.commitTitle}
        description={importsCopy.commitDescription(selected.length)}
        onClose={closeConfirm}
        footer={
          <>
            <Button variant="outline" onClick={closeConfirm}>{importsCopy.review}</Button>
            <Button disabled={busy} onClick={() => run(submit)}>
              {busy ? importsCopy.submitting : importsCopy.commit}
            </Button>
          </>
        }
      >
        {error && (
          <p role="alert" className="mb-3 text-sm text-negative">
            {error}
          </p>
        )}
        <p className="text-sm">{importsCopy.commitHelp}</p>
        {batch?.source === 'agent' && <section aria-label={agentCopy.selectionTitle} className="mt-4 space-y-2 text-sm">
          <h4 className="font-medium">{agentCopy.selectionTitle} · {importsCopy.version}{batch.revision}</h4>
          <ul className="space-y-1">{rows.filter(row=>selected.includes(row.index)).map(row=><li key={row.index} className="break-words">
            {row.name} · {actions[row.action]}：{row.before ? text(row.before.amount_original)+' '+text(row.before.currency) : '—'} → {text(row.after?.amount_original)} {text(row.after?.currency)}
            {row.rollover && <span className="block text-muted-foreground">{agentCopy.rollover(row.rollover.old_effective_to,row.rollover.effective_from)}</span>}
          </li>)}</ul>
        </section>}
      </Dialog>
    </div>
  );
}
