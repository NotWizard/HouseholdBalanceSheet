import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2 } from 'lucide-react';
import { agentCopy as c } from '../../content/agentCopy';
import {
  getAgentConnections,
  getAgentInfo,
  pairAgent,
  revokeAgent,
} from '../../services/agent';
import {
  connectorConfig,
  type AgentConnection,
  type AgentScope,
  type ConfigFormat,
} from '../../services/agentContract';
import { formatError } from '../../utils/formatError';
import { formatUtcDateTime } from '../../utils/format';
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

const connectionsKey = ['agent-connections'];

export function AgentConnections({timeZone}:{timeZone?:string}) {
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
  const [feedback, setFeedback] = useState(''),
    [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const picked = connections.data?.find((row) => row.id === selected);
  const available = info.data?.available === true;
  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFeedback('');
    setError('');
    try {
      await action();
    } catch (e) {
      setError(formatError(e));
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
    setFeedback('');
    setError('');
  }
  const state = (
    <>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="text-sm text-muted-foreground">
          {feedback}
        </p>
      )}
    </>
  );
  return (
    <Card id="agent-connections">
      <CardHeader>
        <CardTitle>{c.title}</CardTitle>
        <CardDescription>{c.intro}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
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
          <p className="text-sm text-muted-foreground">
            {info.data?.reason || c.unavailable}
          </p>
        ) : (
          <>
            <div className="text-sm">
              <span className="text-muted-foreground">{c.ledger}：</span>
              {info.data?.ledger_name}
              <span className="ml-2 break-all text-xs text-muted-foreground">
                {info.data?.ledger_id}
              </span>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              {c.privacy}
            </p>
            {(info.data?.guide_path || info.data?.skill_path) && (
              <details className="text-sm">
                <summary className="cursor-pointer text-primary">
                  {c.guides}
                </summary>
                <p className="my-2 max-w-prose text-muted-foreground">
                  {c.guideInfo}
                </p>
                {[
                  [c.guidePath, info.data.guide_path],
                  [c.skillPath, info.data.skill_path],
                ].map(
                  ([label, path]) =>
                    path && (
                      <label key={label} className="mb-2 grid gap-1">
                        {label}
                        <Input
                          value={path}
                          readOnly
                          onFocus={(e) => e.currentTarget.select()}
                        />
                      </label>
                    ),
                )}
              </details>
            )}
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim()) return;
                void run(async () => {
                  const row = await pairAgent(name.trim(), scope);
                  remember(row);
                  show(row.id);
                  setName('');
                  setScope('read');
                });
              }}
            >
              <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm">
                {c.name}
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={64}
                  required
                  disabled={busy}
                  placeholder={c.nameHint}
                />
              </label>
              <label className="grid gap-1 text-sm">
                {c.scope}
                <Select
                  value={scope}
                  disabled={busy}
                  onChange={(e) =>
                    setScope(e.target.value === 'draft' ? 'draft' : 'read')
                  }
                  options={[
                    { value: 'read', label: c.read },
                    { value: 'draft', label: c.draft },
                  ]}
                />
              </label>
              <Button type="submit" disabled={busy || !name.trim()}>
                <Link2 size={16} aria-hidden="true" />
                {c.create}
              </Button>
            </form>
            <section className="space-y-2" aria-label={c.connections}>
              <h4 className="text-sm font-medium">{c.connections}</h4>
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
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="break-all text-sm font-medium">
                          {row.name}
                        </span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {row.scope === 'read' ? c.read : c.draft}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          aria-pressed={selected === row.id}
                          onClick={() => show(row.id)}
                        >
                          {c.configure}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setError('');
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
            </section>
            {picked && !connections.isError && (
              <div className="min-w-0 space-y-2 rounded-xl bg-secondary/50 p-4">
                <label className="grid max-w-xs gap-1 text-sm">
                  {c.format}
                  <Select
                    value={format}
                    disabled={busy}
                    onChange={(e) => {
                      setFormat(e.target.value as ConfigFormat);
                      setFeedback('');
                    }}
                    options={[
                      { value: 'json', label: c.json },
                      { value: 'toml', label: c.toml },
                      { value: 'cli', label: c.cli },
                    ]}
                  />
                </label>
                <p className="text-sm text-muted-foreground">
                  {format === 'cli' ? c.cliHelp : c.configHelp} {c.offline}
                </p>
                <textarea
                  aria-label={c.config}
                  readOnly
                  value={connectorConfig(picked, format)}
                  className="block w-full min-w-0 resize-y rounded-lg border bg-card p-3 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  rows={format === 'json' ? 8 : 3}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        try {
                          await navigator.clipboard.writeText(
                            connectorConfig(picked, format),
                          );
                          setFeedback(c.copied);
                        } catch {
                          setFeedback(c.copyFailed);
                        }
                      })
                    }
                  >
                    {c.copy}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        const list = await getAgentConnections();
                        client.setQueryData(connectionsKey, list);
                        const row = list.find((item) => item.id === picked.id);
                        setFeedback(
                          !row
                            ? c.missing
                            : row.last_used_at
                              ? c.lastUsed(formatUtcDateTime(row.last_used_at,timeZone))
                              : c.never,
                        );
                      })
                    }
                  >
                    {c.check}
                  </Button>
                </div>
              </div>
            )}
            {!revoke && state}
          </>
        )}
      </CardContent>
      <Dialog
        open={!!revoke}
        title={c.revokeTitle}
        onClose={() => {
          if (!busy) {
            setRevoke(null);
            setError('');
          }
        }}
        footer={
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setRevoke(null)}
            >
              {c.cancel}
            </Button>
            <Button
              variant="destructive"
              disabled={!revoke || busy}
              onClick={() =>
                revoke &&
                void run(async () => {
                  await revokeAgent(revoke.id);
                  client.setQueryData<AgentConnection[]>(
                    connectionsKey,
                    (old) => (old ?? []).filter((row) => row.id !== revoke.id),
                  );
                  if (selected === revoke.id) setSelected('');
                  setRevoke(null);
                  setFeedback(c.revoked);
                })
              }
            >
              {busy ? c.revoking : c.revoke}
            </Button>
          </>
        }
      >
        <p className="text-sm">{c.revokeHelp(revoke?.name ?? '')}</p>
        {state}
      </Dialog>
    </Card>
  );
}
