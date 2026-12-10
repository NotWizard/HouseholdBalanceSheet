import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Info, Link2, ShieldCheck } from 'lucide-react';
import { agentCopy as c } from '../../content/agentCopy';
import {
  getAgentConnections,
  getAgentInfo,
  pairAgent,
  revokeAgent,
} from '../../services/agent';
import {
  agentRegisterCommand,
  agentSetupPrompt,
  agentStarterPrompts,
  connectorConfig,
  type AgentConnection,
  type AgentScope,
  type ConfigFormat,
} from '../../services/agentContract';
import { formatError } from '../../utils/formatError';
import { formatUtcDateTime } from '../../utils/format';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/card';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { Textarea } from '../ui/textarea';

const connectionsKey = ['agent-connections'];
const registrationHosts = ['codex', 'claude'] as const;
type Action = 'create' | 'check' | 'revoke';

function AgentOnboarding() {
  const { onboarding } = c;
  const capabilities = [
    { label: onboarding.readLabel, items: onboarding.read, variant: 'subtle' },
    { label: onboarding.draftLabel, items: onboarding.draft, variant: 'subtle' },
    { label: onboarding.guardLabel, items: onboarding.guards, variant: 'outline' },
  ] as const;
  return (
    <div className="space-y-4">
      <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {onboarding.steps.map(({ title, help }, index) => (
          <li key={title} className="ledger-well flex items-start gap-2.5 p-3.5 md:flex-col lg:flex-row">
            <Badge variant="outline" className="shrink-0 font-mono tabular-nums">
              {`0${index + 1}`}
            </Badge>
            <div className="min-w-0 space-y-1">
              <h4 className="text-sm font-semibold">{title}</h4>
              <p className="text-sm leading-relaxed text-muted-foreground">{help}</p>
            </div>
          </li>
        ))}
      </ol>
      <section className="space-y-2" aria-labelledby="agent-boundaries-title">
        <h4 id="agent-boundaries-title" className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          {onboarding.boundaries}
        </h4>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {capabilities.map(({ label, items, variant }) => (
            <div key={label} className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-xs text-muted-foreground">{label}</span>
              {items.map((item) => <Badge key={item} variant={variant}>{item}</Badge>)}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function AgentConnections({ timeZone }: { timeZone?: string }) {
  const client = useQueryClient();
  const info = useQuery({ queryKey: ['agent-info'], queryFn: getAgentInfo });
  const connections = useQuery({
    queryKey: connectionsKey,
    queryFn: getAgentConnections,
    enabled: info.data?.available === true,
  });
  const [name, setName] = useState(''),
    [scope, setScope] = useState<AgentScope>('read');
  const [selected, setSelected] = useState(''),
    [revoke, setRevoke] = useState<AgentConnection | null>(null);
  const [format, setFormat] = useState<ConfigFormat>('json');
  const [notice, setNotice] = useState<{ action: Action; text: string; failed?: boolean } | null>(null);
  const [copyResult, setCopyResult] = useState<{ key: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const picked = connections.data?.find((row) => row.id === selected);
  const available = info.data?.available === true;
  const skillPath = info.data?.skill_path;
  const guidePath = info.data?.guide_path;
  const setupPrompt = picked ? agentSetupPrompt(picked, { skillPath, guidePath }) : '';
  const manualConfig = picked ? connectorConfig(picked, format) : '';
  const copiedKey = copyResult?.ok ? copyResult.key : null;

  useEffect(() => {
    if (!copyResult?.ok) return;
    const timer = window.setTimeout(() => setCopyResult(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copyResult]);

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyResult({ key, ok: true });
    } catch {
      setCopyResult({ key, ok: false });
    }
  }

  function copyButton(
    key: string,
    text: string,
    label: string,
    options?: { describedBy?: string; primary?: boolean },
  ) {
    const Icon = copiedKey === key ? Check : Copy;
    return (
      <Button
        type="button"
        variant={options?.primary ? 'default' : 'outline'}
        size={options?.primary ? 'default' : 'sm'}
        aria-describedby={options?.describedBy}
        onClick={() => void copyText(key, text)}
      >
        <Icon size={16} className="shrink-0" aria-hidden="true" />
        {label}
      </Button>
    );
  }

  function copyStatus(key: string, success: string = c.copiedShort, failure: string = c.clipboardUnavailable) {
    return (
      <span role="status" className={copiedKey === key ? 'text-xs font-medium text-positive' : 'text-xs text-muted-foreground'}>
        {copyResult?.key === key ? (copyResult.ok ? success : failure) : ''}
      </span>
    );
  }

  async function run(action: Action, work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await work();
    } catch (e) {
      setNotice({ action, text: formatError(e), failed: true });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const remember = (row: AgentConnection) =>
    client.setQueryData<AgentConnection[]>(connectionsKey, (old) => [
      ...(old ?? []).filter((r) => r.id !== row.id),
      row,
    ]);
  function show(id: string) {
    setSelected(id);
    setNotice(null);
    setCopyResult(null);
  }
  function actionNotice(action: Action) {
    if (notice?.action !== action) return null;
    return (
      <p role={notice.failed ? 'alert' : 'status'} className={notice.failed ? 'text-sm text-negative' : 'text-sm text-muted-foreground'}>
        {notice.text}
      </p>
    );
  }
  return (
    <Card id="agent-connections">
      <CardHeader>
        <CardTitle>{c.title}</CardTitle>
        <CardDescription>{c.intro}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-5">
        <AgentOnboarding />
        {info.isError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-negative">
              {formatError(info.error)}
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void info.refetch()}
            >
              {c.retry}
            </Button>
          </div>
        ) : info.isLoading ? (
          <p className="text-sm text-muted-foreground">{c.loading}</p>
        ) : !available ? (
          <div className="ledger-well flex items-start gap-2.5 p-3.5 text-sm text-muted-foreground">
            <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="min-w-0 [overflow-wrap:anywhere]">{info.data?.reason || c.unavailable}</p>
          </div>
        ) : (
          <>
            <div className="ledger-well space-y-1.5 p-3.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="text-muted-foreground">{c.ledger}</span>
                <strong className="min-w-0 font-semibold [overflow-wrap:anywhere]">{info.data?.ledger_name}</strong>
                <Badge variant="outline" className="whitespace-normal break-all font-mono font-medium">
                  {info.data?.ledger_id}
                </Badge>
              </div>
              <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">{c.privacy}</p>
            </div>
            <form
              className="space-y-2"
              aria-labelledby="agent-create-title"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim()) return;
                void run('create', async () => {
                  const row = await pairAgent(name.trim(), scope);
                  remember(row);
                  show(row.id);
                  setFormat('json');
                  setName('');
                  setScope('read');
                });
              }}
            >
              <h4 id="agent-create-title" className="text-sm font-semibold">{c.createTitle}</h4>
              <div className="flex flex-wrap items-end gap-3">
                <div className="grid min-w-0 flex-1 basis-48 gap-1 text-sm">
                  <label htmlFor="agent-connection-name">{c.name}</label>
                  <Input
                    id="agent-connection-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={64}
                    required
                    disabled={busy}
                    placeholder={c.nameHint}
                  />
                </div>
                <div className="grid min-w-0 max-w-full gap-1 text-sm">
                  <label htmlFor="agent-connection-scope">{c.scope}</label>
                  <Select
                    id="agent-connection-scope"
                    value={scope}
                    disabled={busy}
                    aria-describedby="agent-scope-hint"
                    onChange={(e) => setScope(e.target.value === 'draft' ? 'draft' : 'read')}
                    options={[
                      { value: 'read', label: c.read },
                      { value: 'draft', label: c.draft },
                    ]}
                  />
                </div>
                <Button type="submit" variant="secondary" disabled={busy || !name.trim()}>
                  <Link2 size={16} className="shrink-0" aria-hidden="true" />
                  {c.create}
                </Button>
              </div>
              <p id="agent-scope-hint" className="text-sm text-muted-foreground">{c.scopeHints[scope]}</p>
              {actionNotice('create')}
            </form>
            <section className="space-y-2" aria-label={c.connections}>
              <h4 className="text-sm font-semibold">{c.connections}</h4>
              {connections.isError ? (
                <>
                  <p role="alert" className="text-sm text-negative">
                    {formatError(connections.error)}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void connections.refetch()}
                  >
                    {c.retry}
                  </Button>
                </>
              ) : connections.isLoading ? (
                <p className="text-sm text-muted-foreground">{c.loading}</p>
              ) : !connections.data?.length ? (
                <p className="text-sm text-muted-foreground">{c.empty}</p>
              ) : (
                <ul className="space-y-2">
                  {connections.data.map((row) => (
                    <li
                      key={row.id}
                      className="ledger-well flex flex-wrap items-center justify-between gap-2 p-3"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold [overflow-wrap:anywhere]">{row.name}</span>
                        <Badge variant={row.scope === 'read' ? 'outline' : 'default'}>{c[row.scope]}</Badge>
                        <Badge variant={row.last_used_at ? 'success' : 'subtle'} dot>
                          {row.last_used_at ? c.connected : c.unverified}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          aria-pressed={selected === row.id}
                          className="aria-pressed:border-primary/25 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                          onClick={() => show(row.id)}
                        >
                          {c.configure}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setNotice(null);
                            setRevoke(row);
                          }}
                        >
                          {c.revoke}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {!revoke && actionNotice('revoke')}
              {!picked && actionNotice('check')}
            </section>
            {picked && !connections.isError && (
              <div className="min-w-0 space-y-5">
                <section className="space-y-3 rounded-xl border border-primary/25 bg-accent/40 p-4" aria-labelledby="agent-setup-title">
                  <div className="space-y-1">
                    <h4 id="agent-setup-title" className="text-base font-bold">{c.setup.title}</h4>
                    <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">{c.setup.help}</p>
                  </div>
                  <pre
                    role="region"
                    aria-label={c.setup.preview}
                    tabIndex={0}
                    className="max-h-56 min-w-0 overflow-auto whitespace-pre-wrap rounded-xl border border-border/70 bg-card p-3.5 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]"
                  >
                    {setupPrompt}
                  </pre>
                  <div className="flex flex-wrap items-center gap-2">
                    {copyButton(`${picked.id}:setup`, setupPrompt, c.setup.copy, { primary: true })}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run('check', async () => {
                          const list = await getAgentConnections();
                          client.setQueryData(connectionsKey, list);
                          const row = list.find((item) => item.id === picked.id);
                          const text = !row
                            ? c.missing
                            : row.last_used_at
                              ? c.lastUsed(formatUtcDateTime(row.last_used_at, timeZone))
                              : c.never;
                          setNotice({ action: 'check', text });
                        })
                      }
                    >
                      {c.check}
                    </Button>
                    {copyStatus(`${picked.id}:setup`, c.setup.copied)}
                  </div>
                  {actionNotice('check')}
                </section>
                <section className="space-y-2" aria-labelledby="agent-registration-title">
                  <h4 id="agent-registration-title" className="text-sm font-semibold">{c.registration.title}</h4>
                  <p className="text-sm text-muted-foreground">{c.registration.help}</p>
                  {registrationHosts.map((host) => {
                    const command = agentRegisterCommand(picked, host);
                    const labelId = `agent-registration-${host}`;
                    const key = `${picked.id}:${host}`;
                    return (
                      <div key={host} className="ledger-well grid items-center gap-2 p-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto]">
                        <span id={labelId} className="text-sm font-semibold">{c.registration[host]}</span>
                        <div role="group" aria-labelledby={labelId} tabIndex={0} className="min-w-0 overflow-x-auto whitespace-nowrap rounded-lg border border-border/70 bg-card px-2.5 py-2 font-mono text-xs">
                          <code>{command}</code>
                        </div>
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                          {copyButton(key, command, c.registration.copy, { describedBy: labelId })}
                          {copyStatus(key)}
                        </div>
                      </div>
                    );
                  })}
                </section>
                <section className="space-y-2" aria-labelledby="agent-starters-title">
                  <h4 id="agent-starters-title" className="text-sm font-semibold">{c.starters.title}</h4>
                  <ul className={`grid grid-cols-1 gap-3 md:grid-cols-2 ${picked.scope === 'draft' ? 'xl:grid-cols-3' : ''}`}>
                    {agentStarterPrompts(picked.scope).map((starter) => {
                      const key = `${picked.id}:${starter.id}`;
                      const summaryId = `agent-starter-${starter.id}`;
                      return (
                        <li key={starter.id} className="ledger-well flex min-w-0 flex-col gap-2 p-3.5">
                          <h5 className="text-sm font-semibold">{starter.title}</h5>
                          <p className="text-sm leading-relaxed text-muted-foreground">{starter.prompt}</p>
                          <div className="mt-auto flex flex-wrap items-center gap-x-2 pt-1">
                            <span id={summaryId} className="sr-only">{starter.summary}</span>
                            {copyButton(key, starter.prompt, c.starters.copy, { describedBy: summaryId })}
                            {copyStatus(key)}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
                <section className="ledger-well space-y-2 p-4" aria-labelledby="agent-manual-title">
                  <h4 id="agent-manual-title" className="text-sm font-semibold">{c.manual}</h4>
                  <div className="grid max-w-xs gap-1 text-sm">
                    <label htmlFor="agent-config-format">{c.format}</label>
                    <Select
                      id="agent-config-format"
                      value={format}
                      disabled={busy}
                      onChange={(e) => setFormat(e.target.value as ConfigFormat)}
                      options={[
                        { value: 'json', label: c.json },
                        { value: 'toml', label: c.toml },
                        { value: 'cli', label: c.cli },
                      ]}
                    />
                  </div>
                  <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
                    {format === 'cli' ? c.cliHelp : c.configHelp} {c.offline}
                  </p>
                  <Textarea
                    aria-label={c.config}
                    readOnly
                    value={manualConfig}
                    className="block font-mono text-xs dark:bg-card"
                    rows={format === 'json' ? 8 : 3}
                  />
                  <div className="flex flex-wrap items-center gap-x-2">
                    {copyButton(`${picked.id}:manual-${format}`, manualConfig, c.copy)}
                    {copyStatus(`${picked.id}:manual-${format}`, c.copied, c.copyFailed)}
                  </div>
                </section>
              </div>
            )}
            {(guidePath || skillPath) && (
              <details className="ledger-well text-sm">
                <summary className="cursor-pointer rounded-xl px-3.5 py-3 font-semibold">
                  {c.guides}
                </summary>
                <div className="space-y-2 border-t border-border/70 p-3.5">
                  <p className="max-w-prose leading-relaxed text-muted-foreground">{c.guideInfo}</p>
                  {[
                    { key: 'guide', label: c.guidePath, path: guidePath },
                    { key: 'skill', label: c.skillPath, path: skillPath },
                  ].map(({ key, label, path }) => path && (
                    <div key={key} className="space-y-1">
                      <label id={`agent-${key}-path-label`} htmlFor={`agent-${key}-path`}>{label}</label>
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                        <Input
                          id={`agent-${key}-path`}
                          value={path}
                          className="font-mono text-xs"
                          readOnly
                          onFocus={(e) => e.currentTarget.select()}
                        />
                        {copyButton(key, path, c.copyPath, { describedBy: `agent-${key}-path-label` })}
                      </div>
                      {copyStatus(key)}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </CardContent>
      <Dialog
        open={!!revoke}
        title={c.revokeTitle}
        onClose={() => {
          if (!busy) {
            setRevoke(null);
            setNotice(null);
          }
        }}
        footer={
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                setRevoke(null);
                setNotice(null);
              }}
            >
              {c.cancel}
            </Button>
            <Button
              variant="destructive"
              disabled={!revoke || busy}
              onClick={() =>
                revoke &&
                void run('revoke', async () => {
                  await revokeAgent(revoke.id);
                  client.setQueryData<AgentConnection[]>(
                    connectionsKey,
                    (old) => (old ?? []).filter((row) => row.id !== revoke.id),
                  );
                  if (selected === revoke.id) setSelected('');
                  setRevoke(null);
                  setNotice({ action: 'revoke', text: c.revoked });
                })
              }
            >
              {busy ? c.revoking : c.revoke}
            </Button>
          </>
        }
      >
        <p className="text-sm">{c.revokeHelp(revoke?.name ?? '')}</p>
        {revoke && actionNotice('revoke')}
      </Dialog>
    </Card>
  );
}
