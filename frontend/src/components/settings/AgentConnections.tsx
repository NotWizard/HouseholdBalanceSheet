import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronRight, Copy, Info, ShieldCheck } from 'lucide-react';
import { agentCopy as c } from '../../content/agentCopy';
import {
  ensureDefaultAgentConnection, getAgentConnections, getAgentInfo, pairAgent,
  revokeAgent, updateAgentConnectionScope, verifyAgentConnection,
} from '../../services/agent';
import {
  agentHostSnippet, agentSetupPrompt, agentSkillsInstallPrompt, agentWorkflowCards, HOMEFOLIO_MCP_TOOLS,
  type AgentConnection, type AgentHostTab, type AgentInfo, type AgentScope, type AgentVerifyResult,
} from '../../services/agentContract';
import { formatError } from '../../utils/formatError';
import { formatUtcDateTime } from '../../utils/format';
import { Badge } from '../ui/badge';
import { Button, type ButtonProps } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Dialog } from '../ui/dialog';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { Textarea } from '../ui/textarea';

const scopes = ['read', 'draft'] as const;
const hosts: AgentHostTab[] = ['codex', 'antigravity', 'claude', 'json'];
type Action = 'prepare' | 'scope' | 'check' | 'create' | 'revoke';
type Notice = { action: Action; text: string; failed?: boolean };

function pausePreference(ledgerId: string, paused?: boolean) {
  const key = 'homefolio.agent-paused.' + encodeURIComponent(ledgerId);
  try {
    if (location.protocol === 'http:' && location.hostname === '127.0.0.1') {
      // The local Web launcher can change ports. Only store this non-secret preference.
      if (paused === undefined) return document.cookie.split('; ').includes(key + '=1');
      document.cookie = key + '=1; Path=/; SameSite=Strict; Max-Age=' + (paused ? 31_536_000 : 0);
    } else {
      if (paused === undefined) return localStorage.getItem(key) === '1';
      if (paused) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    }
  } catch { /* Pause still applies in this view if storage is disabled. */ }
  return false;
}

function CopyAction({
  text, label, variant = 'outline', size = 'sm', success = c.copiedShort,
  describedBy, onFailure, fallbackLabel, className, buttonClassName,
}: {
  text: string;
  label: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  success?: string;
  describedBy?: string;
  onFailure?: () => void;
  fallbackLabel?: string;
  className?: string;
  buttonClassName?: string;
}) {
  const [outcome, setOutcome] = useState<{ ok: boolean } | null>(null);
  useEffect(() => {
    if (!outcome?.ok) return;
    const timer = window.setTimeout(() => setOutcome(null), 2200);
    return () => window.clearTimeout(timer);
  }, [outcome]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setOutcome({ ok: true });
    } catch {
      setOutcome({ ok: false });
      onFailure?.();
    }
  }

  const Icon = outcome?.ok ? Check : Copy;
  return (
    <div className={'flex min-w-0 flex-wrap items-center gap-x-2 ' + (className ?? '')}>
      <Button type="button" variant={variant} size={size} className={buttonClassName}
        aria-describedby={describedBy} onClick={() => void copy()}>
        <Icon size={15} className="shrink-0" aria-hidden="true" />
        {label}
      </Button>
      <span role="status" className={outcome?.ok ? 'text-xs font-medium text-positive' : 'text-xs text-muted-foreground'}>
        {outcome && (outcome.ok ? success : c.clipboardUnavailable)}
      </span>
      {outcome?.ok === false && fallbackLabel && (
        <Textarea aria-label={fallbackLabel} className="mt-2 basis-full font-mono text-xs"
          readOnly value={text} rows={4} onFocus={(event) => event.currentTarget.select()} />
      )}
    </div>
  );
}

function AgentDrawer({ title, children, summaryRef }: {
  title: string;
  children: ReactNode;
  summaryRef?: React.Ref<HTMLElement>;
}) {
  return (
    <details className="ledger-well group">
      <summary ref={summaryRef}
        className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3.5 py-3 text-sm font-semibold hover:bg-surface-strong [&::-webkit-details-marker]:hidden">
        <ChevronRight size={16} className="shrink-0 text-muted-foreground group-open:rotate-90" aria-hidden="true" />
        {title}
      </summary>
      <div className="space-y-4 border-t border-border/70 p-3 sm:p-4">{children}</div>
    </details>
  );
}

function SkillsHub({ info, scope }: { info: AgentInfo; scope: AgentScope }) {
  const { skills, skills_root: skillsRoot, skill_path: skillPath, guide_path: guidePath } = info;
  return (
    <section aria-labelledby="agent-skills-title" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          <h4 id="agent-skills-title" className="text-base font-bold">{c.skills.title}</h4>
          <p className="text-sm text-muted-foreground">{c.skills.help}</p>
        </div>
        {(skillsRoot || skillPath || skills?.length) ? (
          <CopyAction label={c.skills.copy} fallbackLabel={c.skills.prompt}
            text={agentSkillsInstallPrompt({ skills, skillsRoot, skillPath, guidePath })} />
        ) : null}
      </div>
      {skills?.length ? (
        <ul aria-label={c.skills.installedList} className="divide-y divide-border/70 rounded-xl border border-border/70 bg-surface-subtle/50 px-3">
          {skills.map((skill) => (
            <li key={skill.path} className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1 py-2.5 sm:flex-nowrap">
              <Badge variant="outline" className="shrink-0 whitespace-normal [overflow-wrap:anywhere] sm:max-w-[35%]">{skill.name}</Badge>
              {skill.description && <p className="min-w-0 text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{skill.description}</p>}
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{c.skills.empty}</p>}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {agentWorkflowCards(scope).map(({ id, title, summary, prompt, needsDraft }) => (
          <li key={id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-border/70 p-3.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h5 id={'agent-workflow-' + id} className="text-sm font-semibold">{title}</h5>
              {needsDraft && <Badge variant="subtle">{c.needsDraft}</Badge>}
            </div>
            <p className="text-xs font-medium text-muted-foreground">{summary}</p>
            <p className="text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{prompt}</p>
            <CopyAction className="mt-auto pt-0.5" label={c.starterCopy} text={prompt} describedBy={'agent-workflow-' + id} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ManualConfig({ row, info }: { row?: AgentConnection; info: AgentInfo }) {
  const [host, setHost] = useState<AgentHostTab>('codex');
  const snippet = row && agentHostSnippet(row, host);
  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    const index = hosts.indexOf(host);
    const next = ({
      ArrowLeft: (index + hosts.length - 1) % hosts.length,
      ArrowRight: (index + 1) % hosts.length,
      Home: 0, End: hosts.length - 1,
    } as Record<string, number>)[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setHost(hosts[next]);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }
  return (
    <AgentDrawer title={c.manual}>
      {snippet ? (
        <div className="min-w-0 space-y-2">
          <div role="tablist" aria-label={c.host} onKeyDown={moveTab}
            className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-surface-strong/70 p-1">
            {hosts.map((tab) => (
              <button key={tab} type="button" role="tab" id={'agent-host-' + tab}
                aria-controls="agent-host-config" aria-selected={host === tab} tabIndex={host === tab ? 0 : -1}
                className="ledger-segment shrink-0 whitespace-nowrap aria-selected:bg-card aria-selected:text-foreground aria-selected:underline aria-selected:shadow-card underline-offset-4"
                onClick={() => setHost(tab)}>
                {c.hosts[tab]}
              </button>
            ))}
          </div>
          <div id="agent-host-config" role="tabpanel" aria-labelledby={'agent-host-' + host}>
            <div className="space-y-2 text-sm">
              <p className="font-medium [overflow-wrap:anywhere]">{snippet.fileHint}</p>
              <p className="text-muted-foreground">{c.configHelp} {c.offline}</p>
              <Textarea aria-label={c.config} readOnly value={snippet.content}
                className="block font-mono text-xs" rows={host === 'codex' ? 4 : 8} />
              <div key={row?.id + ':' + host} className="flex flex-wrap items-start gap-2">
                <CopyAction text={snippet.content} label={c.copy} />
                {snippet.cliCommand && <CopyAction text={snippet.cliCommand} label={c.copyCommand} fallbackLabel={c.command} />}
              </div>
            </div>
          </div>
        </div>
      ) : <p className="text-sm text-muted-foreground">{c.manualEmpty}</p>}
      {[
        { key: 'launcher', label: c.launcher, path: row?.connector_args_prefix[0] || row?.connector_command },
        { key: 'skill', label: c.skillPath, path: info.skills_root || info.skill_path },
        { key: 'guide', label: c.guidePath, path: info.guide_path },
      ].map(({ key, label, path }) => path && (
        <div key={key} className="min-w-0 space-y-1 text-sm">
          <label id={'agent-label-' + key} htmlFor={'agent-path-' + key}>{label}</label>
          <div className="flex min-w-0 flex-wrap gap-x-2 gap-y-1">
            <Input id={'agent-path-' + key} className="min-w-0 flex-1 basis-32 font-mono text-xs" readOnly value={path}
              onFocus={(event) => event.currentTarget.select()} />
            <CopyAction text={path} label={c.copyPath} describedBy={'agent-label-' + key} />
          </div>
        </div>
      ))}
      <div className="space-y-2">
        <h4 id="agent-tools-title" className="text-sm font-semibold">{c.tools}</h4>
        <table aria-labelledby="agent-tools-title" className="w-full table-fixed text-left text-xs">
          <thead className="text-muted-foreground">
            <tr className="border-b border-border/70">
              <th scope="col" className="w-[5.6rem] pb-2 font-medium sm:w-32">{c.toolName}</th>
              <th scope="col" className="w-[4.45rem] pb-2 font-medium sm:w-28">{c.scope}</th>
              <th scope="col" className="pb-2 font-medium">{c.toolUse}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {HOMEFOLIO_MCP_TOOLS.map(({ name, access, description }) => (
              <tr key={name} className="align-top">
                <th scope="row" className="py-2 pr-1 font-mono font-medium [overflow-wrap:anywhere]">{name}</th>
                <td className="py-2 pr-1"><Badge variant={access === 'read' ? 'outline' : 'default'}>{access === 'read' ? c.read : c.propose}</Badge></td>
                <td className="py-2 text-muted-foreground">{description}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="flex flex-wrap gap-1.5">
          {c.guards.map(guard => <li key={guard}><Badge variant="outline">{guard}</Badge></li>)}
        </ul>
        <p className="text-xs leading-relaxed text-muted-foreground">{c.privacy}</p>
      </div>
    </AgentDrawer>
  );
}

function ConnectionHub({ info, timeZone }: { info: AgentInfo; timeZone?: string }) {
  const client = useQueryClient();
  const connectionsKey = useMemo(() => ['agent-connections', info.ledger_id], [info.ledger_id]);
  const connections = useQuery({ queryKey: connectionsKey, queryFn: getAgentConnections });
  const rows = connections.data ?? [];
  const [selected, setSelected] = useState('');
  const picked = rows.find(row => row.id === selected) ?? rows[0];
  const [manualDisabled, setManualDisabled] = useState(() => pausePreference(info.ledger_id));
  const [preview, setPreview] = useState(false);
  const [verified, setVerified] = useState<{ id: string; result: AgentVerifyResult }>();
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<AgentScope>('read');
  const [revoke, setRevoke] = useState<AgentConnection | null>(null);
  const locked = useRef(false);
  const ensuring = useRef(false);
  const advancedSummary = useRef<HTMLElement>(null);

  const run = useCallback(async (action: Action, work: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(action);
    setNotice(null);
    try {
      await work();
    } catch (error) {
      setNotice({ action, text: formatError(error), failed: true });
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }, []);
  const remember = useCallback(async (row: AgentConnection) => {
    await client.cancelQueries({ queryKey: connectionsKey });
    client.setQueryData<AgentConnection[]>(connectionsKey, (old = []) =>
      old.some(item => item.id === row.id) ? old.map(item => item.id === row.id ? row : item) : [...old, row]);
  }, [client, connectionsKey]);
  const setPaused = useCallback((value: boolean) => {
    pausePreference(info.ledger_id, value);
    setManualDisabled(value);
  }, [info.ledger_id]);
  const prepare = useCallback(() => run('prepare', async () => {
    const row = await ensureDefaultAgentConnection();
    await remember(row);
    setSelected(row.id);
    setPaused(false);
  }), [remember, run, setPaused]);

  useEffect(() => {
    if (!connections.isSuccess || connections.isFetching || connections.data.length ||
        manualDisabled || ensuring.current) return;
    if (pausePreference(info.ledger_id)) {
      setManualDisabled(true);
      return;
    }
    ensuring.current = true;
    void prepare();
  }, [connections.isSuccess, connections.isFetching, connections.data, info.ledger_id, manualDisabled, prepare]);

  function switchTo(id: string) {
    setSelected(id);
    setPreview(false);
    setVerified(undefined);
    setNotice(null);
  }
  function actionNotice(action: Action) {
    return notice?.action === action && (
      <p role={notice.failed ? 'alert' : 'status'} className={notice.failed ? 'text-sm text-negative' : 'text-sm text-muted-foreground'}>
        {notice.text}
      </p>
    );
  }
  async function remove(row: AgentConnection) {
    await revokeAgent(row.id);
    await client.cancelQueries({ queryKey: connectionsKey });
    const remaining = (client.getQueryData<AgentConnection[]>(connectionsKey) ?? []).filter(item => item.id !== row.id);
    if (!remaining.length) setPaused(true);
    client.setQueryData(connectionsKey, remaining);
    if (picked?.id === row.id) switchTo('');
    setRevoke(null);
    setNotice({ action: 'revoke', text: c.revoked });
    window.requestAnimationFrame(() => advancedSummary.current?.focus());
  }

  if (!connections.isSuccess) return connections.isError
    ? <ReadFailure error={connections.error} retry={connections.refetch} />
    : <p role="status" className="text-sm text-muted-foreground">{c.loading}</p>;

  const setupPrompt = picked && agentSetupPrompt(picked, {
    skillsRoot: info.skills_root, skillPath: info.skill_path, skills: info.skills, guidePath: info.guide_path,
  });
  const check = verified && verified.id === picked?.id && verified.result.scope === picked?.scope ? verified.result : null;

  return (
    <>
      <div className="ledger-well space-y-3 border-primary/25 p-3.5 sm:space-y-4 sm:p-5">
        {picked && setupPrompt ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
                  <span className="text-muted-foreground">{c.ledger}</span>
                  <strong className="min-w-0 font-semibold [overflow-wrap:anywhere]">{info.ledger_name}</strong>
                  <Badge variant="outline" className="whitespace-normal px-1.5 font-mono text-[10px] font-medium tracking-tight [overflow-wrap:anywhere] sm:px-2 sm:text-[11px] sm:tracking-normal">
                    {info.ledger_id}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{c.currentConnection} · {picked.name}</p>
              </div>
              <div className="ledger-segments" role="group" aria-label={c.scope}>
                {scopes.map((value) => (
                  <button key={value} type="button" className="ledger-segment aria-disabled:opacity-65"
                    aria-pressed={value === picked.scope} aria-disabled={busy !== null}
                    onClick={() => {
                      if (value === picked.scope) return;
                      void run('scope', async () => {
                        await remember(await updateAgentConnectionScope(picked.id, value));
                        setVerified(undefined);
                        setNotice({ action: 'scope', text: c.scopeSaved });
                      });
                    }}>
                    {c[value]}
                  </button>
                ))}
              </div>
            </div>
            <p className="max-w-prose text-sm leading-relaxed text-foreground">{c.setup.help}</p>
            <div className="flex flex-wrap items-start gap-2">
              <CopyAction key={picked.id + picked.scope} text={setupPrompt} label={c.setup.copy}
                variant="default" size="default" className="w-full sm:w-auto" buttonClassName="w-full sm:w-auto"
                success={c.setup.copied} onFailure={() => setPreview(true)} />
              <Button type="button" variant="outline" aria-disabled={busy !== null} className="px-2.5 aria-disabled:opacity-65 sm:px-4"
                onClick={() => void run('check', async () => {
                  const result = await verifyAgentConnection(picked.id);
                  await remember({ ...picked, scope: result.scope, last_used_at: result.last_used_at });
                  setVerified({ id: picked.id, result });
                })}>
                {c.check}
              </Button>
              <Button type="button" variant="ghost" className="px-2.5 sm:px-4" aria-expanded={preview} aria-controls="agent-setup-prompt"
                onClick={() => setPreview(!preview)}>
                {preview ? c.setup.hide : c.setup.show}
              </Button>
            </div>
            <div hidden={!preview} id="agent-setup-prompt">
              {preview && (
                <pre role="region" aria-label={c.setup.preview} tabIndex={0}
                  className="max-h-64 min-w-0 overflow-auto whitespace-pre-wrap rounded-xl border border-border/70 bg-card p-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
                  {setupPrompt}
                </pre>
              )}
            </div>
            {actionNotice('scope')}
            <div className="space-y-1 text-sm" role="status">
              {busy === 'check' ? (
                <p className="text-muted-foreground">{c.checking}</p>
              ) : check?.ok ? (
                <p className="flex items-center gap-1.5 font-medium text-positive">
                  <Check size={15} className="shrink-0" aria-hidden="true" />{c.healthy(check.tool_count)}
                </p>
              ) : check ? (
                <p className="text-negative">{check.detail ?? c.checkFailed}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">{picked.last_used_at ? c.lastUsed(formatUtcDateTime(picked.last_used_at, timeZone)) : c.never}</p>
            </div>
            {actionNotice('check')}
            <p className="flex items-start gap-1.5 border-t border-border/70 pt-2.5 text-xs leading-relaxed text-muted-foreground">
              <ShieldCheck size={15} className="shrink-0" aria-hidden="true" />{c.safety}
            </p>
          </>
        ) : manualDisabled ? (
          <>
            <h4 className="text-sm font-semibold">{c.paused}</h4>
            <p className="text-sm text-muted-foreground">{c.pausedHelp}</p>
            <Button type="button" disabled={busy !== null} onClick={() => void prepare()}>{c.resume}</Button>
            {actionNotice('prepare')}
          </>
        ) : notice?.action === 'prepare' ? (
          <>
            {actionNotice('prepare')}
            <Button type="button" onClick={() => void prepare()}>{c.retrySetup}</Button>
          </>
        ) : <p role="status" className="text-sm text-muted-foreground">{c.preparing}</p>}
      </div>

      <SkillsHub info={info} scope={picked?.scope ?? 'read'} />

      <section aria-label={c.advancedSections} className="space-y-2">
        <ManualConfig row={picked} info={info} />
        <AgentDrawer title={c.advanced} summaryRef={advancedSummary}>
          <section aria-label={c.connections} className="space-y-2">
            <h4 className="text-sm font-semibold">{c.connections}</h4>
            {rows.length ? (
              <ul className="divide-y divide-border/70 rounded-xl border border-border/70 bg-card px-3">
                {rows.map(row => (
                  <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="mr-0.5 min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{row.name}</span>
                      <Badge variant={row.scope === 'read' ? 'outline' : 'default'}>{c[row.scope]}</Badge>
                      <Badge variant={row.last_used_at ? 'success' : 'subtle'} dot>{row.last_used_at ? c.connected : c.unverified}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button type="button" size="sm" variant="outline" disabled={busy !== null} aria-pressed={row.id === picked?.id}
                        className="aria-pressed:border-primary/30 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                        onClick={() => switchTo(row.id)}>
                        {c.configure}
                      </Button>
                      <Button type="button" size="sm" variant="ghost" disabled={busy !== null}
                        onClick={() => { setNotice(null); setRevoke(row); }}>
                        {c.revoke}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">{c.empty}</p>}
            {!revoke && actionNotice('revoke')}
          </section>
          <form aria-labelledby="agent-create-title" className="space-y-2" onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            void run('create', async () => {
              const row = await pairAgent(name.trim(), scope);
              await remember(row);
              switchTo(row.id);
              setPaused(false);
              setName('');
              setScope('read');
              setNotice({ action: 'create', text: c.created });
            });
          }}>
            <h4 id="agent-create-title" className="text-sm font-semibold">{c.createTitle}</h4>
            <div className="flex flex-wrap items-end gap-2">
              <div className="grid min-w-0 flex-1 basis-40 gap-1 text-sm">
                <label htmlFor="agent-connection-name">{c.name}</label>
                <Input id="agent-connection-name" name="name" value={name} onChange={event => setName(event.target.value)}
                  required pattern={String.raw`.*\S.*`} maxLength={64} disabled={busy !== null} placeholder={c.nameHint} />
              </div>
              <div className="grid min-w-0 max-w-full gap-1 text-sm">
                <label htmlFor="agent-connection-scope">{c.scope}</label>
                <Select id="agent-connection-scope" name="scope" value={scope} disabled={busy !== null}
                  onChange={event => setScope(event.target.value === 'draft' ? 'draft' : 'read')}
                  options={scopes.map(value => ({ value, label: c[value] }))} />
              </div>
              <Button type="submit" variant="secondary" disabled={busy !== null}>{busy === 'create' ? c.creating : c.create}</Button>
            </div>
            {actionNotice('create')}
          </form>
        </AgentDrawer>
      </section>

      <Dialog open={!!revoke} title={c.revokeTitle}
        onClose={() => { if (busy === null) { setRevoke(null); setNotice(null); } }}
        footer={(
          <>
            <Button type="button" variant="outline" disabled={busy !== null}
              onClick={() => { setRevoke(null); setNotice(null); }}>
              {c.cancel}
            </Button>
            <Button type="button" variant="destructive" disabled={busy !== null || !revoke}
              onClick={() => revoke && void run('revoke', () => remove(revoke))}>
              {busy === 'revoke' ? c.revoking : c.revoke}
            </Button>
          </>
        )}>
        <p className="text-sm [overflow-wrap:anywhere]">{c.revokeHelp(revoke?.name ?? '')}</p>
        {revoke && actionNotice('revoke')}
      </Dialog>
    </>
  );
}

function ReadFailure({ error, retry }: { error: unknown; retry: () => unknown }) {
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm text-negative">{formatError(error)}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => void retry()}>{c.retry}</Button>
    </div>
  );
}

export function AgentConnections({ timeZone }: { timeZone?: string }) {
  const info = useQuery({ queryKey: ['agent-info'], queryFn: getAgentInfo });
  return (
    <Card id="agent-connections">
      <CardHeader className="px-3.5 pb-4 pt-4 sm:px-5 md:px-6 md:pt-6">
        <CardTitle>{c.title}</CardTitle>
        <CardDescription>{c.intro}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-5 px-3.5 sm:px-5 md:space-y-6 md:px-6">
        {info.isError ? <ReadFailure error={info.error} retry={info.refetch} />
          : info.isLoading ? <p role="status" className="text-sm text-muted-foreground">{c.loading}</p>
          : info.data?.available ? <ConnectionHub key={info.data.ledger_id} info={info.data} timeZone={timeZone} />
          : (
            <div className="ledger-well flex items-start gap-2 p-3.5 text-sm text-muted-foreground">
              <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p className="min-w-0 [overflow-wrap:anywhere]">{info.data?.reason || c.unavailable}</p>
            </div>
          )}
      </CardContent>
    </Card>
  );
}
