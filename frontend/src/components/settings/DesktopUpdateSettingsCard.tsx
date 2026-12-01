import { Download, ExternalLink, RefreshCcw } from 'lucide-react';
import { useState } from 'react';
import { getDesktopBridge, isDesktopRuntime } from '../../config/runtime';
import { formatUpdateDate, formatVersion, getDesktopUpdateSettingsButtonLabel, getStatusCopy, updateCopy } from '../../content/desktopUpdates';
import { didLatestUpdateCheckFail, normalizeUpdateState, resolveDesktopUpdateSettingsAction, shouldReuseRecentUpdateCheck } from '../layout/desktopUpdateNoticeState';
import { useDesktopUpdateState } from '../layout/useDesktopUpdateState';
import { useUpdateAction } from '../layout/useUpdateAction';
import { InstallUpdateDialog } from '../layout/InstallUpdateDialog';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

export function DesktopUpdateSettingsCard({ timeZone }: {timeZone?: string}) {
  const state = useDesktopUpdateState();
  const [open, setOpen] = useState(false);
  const { pending, error, clearError, run } = useUpdateAction();
  if (!isDesktopRuntime()) {
    return null;
  }
  const bridge = getDesktopBridge();
  if (!bridge) return null;
  const status = state?.status ?? 'idle';
  const action = resolveDesktopUpdateSettingsAction(state);
  const copy = getStatusCopy(state);
  const lastChecked = formatUpdateDate(state?.lastCheckedAt, timeZone);
  const published = formatUpdateDate(state?.publishedAt, timeZone);
  const progress = state?.progress ?? null;
  const busy = pending || ['checking', 'downloading', 'preparing', 'installing'].includes(status);
  const act = () => {
    if (action === 'open-install-dialog') { clearError(); setOpen(true); }
    if (action === 'download-update') void run(() => bridge.updates.downloadUpdate(), updateCopy.downloadFailed);
    if (action === 'check-for-updates') void run(async () => {
      const next = status === 'idle' && shouldReuseRecentUpdateCheck(state, Date.now())
        ? state : normalizeUpdateState(await bridge.updates.checkForUpdates());
      if (!next || didLatestUpdateCheckFail(next)) throw new Error(updateCopy.checkFailed);
    }, updateCopy.checkFailed);
  };
  return <>
    <Card>
      <CardHeader><CardTitle>{updateCopy.title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-48 space-y-1 break-words">
            <p role="status" className="font-medium">{copy.title}</p>
            <p className="text-sm text-muted-foreground">{copy.description}</p>
            {lastChecked && <p className="text-xs text-muted-foreground">{updateCopy.lastCheck}：{lastChecked}</p>}
          </div>
          <Button type="button" className="min-w-32" variant={status === 'idle' ? 'secondary' : 'default'}
            disabled={!state || busy || action === 'none'} aria-busy={busy} onClick={act}>
            {status === 'available' && !pending ? <Download size={16} aria-hidden="true" /> :
              <RefreshCcw size={16} aria-hidden="true" className={busy ? 'motion-safe:animate-spin' : ''}/>}
            {getDesktopUpdateSettingsButtonLabel(state)}
          </Button>
        </div>
        {status === 'available' && <div className="space-y-1 break-words rounded-lg border p-4">
          <p className="font-medium">{state?.releaseTitle ?? updateCopy.release(formatVersion(state?.latestVersion))}</p>
          {published && <p className="text-sm text-muted-foreground">{updateCopy.published} {published}</p>}
          {state?.releaseUrl && <a className="inline-flex items-center gap-1 text-sm text-primary underline"
            href={state.releaseUrl} target="_blank" rel="noopener noreferrer">{updateCopy.notes}<ExternalLink size={14} aria-hidden="true"/></a>}
        </div>}
        {status === 'downloading' && <div>
          <progress className="w-full accent-primary" aria-label={updateCopy.progress} max={100} value={progress ?? undefined}/>
          <p className="text-xs text-muted-foreground">{progress === null ? updateCopy.downloading : updateCopy.completed(progress)}</p>
        </div>}
        {!open && error && <p role="alert" className="text-sm text-negative">{error}</p>}
      </CardContent>
    </Card>
    <InstallUpdateDialog open={open} version={state?.latestVersion} error={error} pending={pending}
      onClose={() => { clearError(); setOpen(false); }}
      onInstall={() => void run(async () => { await bridge.updates.installUpdate(); setOpen(false); }, updateCopy.installFailed)} />
  </>;
}
