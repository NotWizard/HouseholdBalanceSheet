import { Download, RefreshCcw } from 'lucide-react';
import { useState } from 'react';
import { getDesktopBridge, isDesktopRuntime } from '../../config/runtime';
import { getDesktopUpdateButtonLabel, updateCopy } from '../../content/desktopUpdates';
import { isDesktopUpdateBusy, resolveDesktopUpdateClickAction, shouldShowDesktopUpdateEntry } from './desktopUpdateNoticeState';
import { useDesktopUpdateState } from './useDesktopUpdateState';
import { useUpdateAction } from './useUpdateAction';
import { InstallUpdateDialog } from './InstallUpdateDialog';
import { Button } from '../ui/button';

export function DesktopUpdateNotice() {
  const state = useDesktopUpdateState();
  const [open, setOpen] = useState(false);
  const { pending, error, clearError, run } = useUpdateAction();
  const bridge = getDesktopBridge();
  const status = state?.status ?? 'idle';
  if (!isDesktopRuntime() || !bridge || !shouldShowDesktopUpdateEntry(status)) return null;
  const busy = pending || isDesktopUpdateBusy(status);
  return <>
    <Button type="button" variant={status === 'error' ? 'outline' : 'secondary'}
      className="w-full justify-start" disabled={busy} aria-busy={busy}
      onClick={() => {
        const action = resolveDesktopUpdateClickAction(state);
        if (action === 'open-install-dialog') { clearError(); setOpen(true); }
        if (action === 'check-for-updates') void run(() => bridge.updates.checkForUpdates(), updateCopy.checkFailed);
        if (action === 'download-update') void run(() => bridge.updates.downloadUpdate(), updateCopy.downloadFailed);
      }}>
      {busy ? <RefreshCcw aria-hidden="true" className="h-4 w-4 shrink-0 motion-safe:animate-spin" /> : <Download aria-hidden="true" className="h-4 w-4 shrink-0" />}
      {getDesktopUpdateButtonLabel(state)}
    </Button>
    {!open && error && <p role="alert" className="mt-1 break-words text-sm text-negative">{error}</p>}
    <InstallUpdateDialog open={open} version={state?.latestVersion} pending={pending} error={error}
      onClose={() => { clearError(); setOpen(false); }}
      onInstall={() => void run(async () => { await bridge.updates.installUpdate(); setOpen(false); }, updateCopy.installFailed)} />
  </>;
}
