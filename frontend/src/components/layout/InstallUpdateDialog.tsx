import { updateCopy } from '../../content/desktopUpdates';
import { Dialog } from '../ui/dialog';
import { Button } from '../ui/button';

export function InstallUpdateDialog({ open, version, pending, error, onClose, onInstall }: {
  open: boolean; version?: string | null; pending: boolean; error: string | null;
  onClose: () => void; onInstall: () => void;
}) {
  return <Dialog open={open} onClose={() => { if (!pending) onClose(); }} title={updateCopy.confirm}
    description={updateCopy.ready(version)} footer={<>
      <Button type="button" variant="outline" onClick={onClose} disabled={pending}>{updateCopy.later}</Button>
      <Button type="button" onClick={onInstall} disabled={pending} aria-busy={pending}>{updateCopy.restart}</Button>
    </>}>
    <p className="text-sm text-muted-foreground">{updateCopy.confirmBody}</p>
    {error && <p role="alert" className="mt-2 text-sm text-negative">{error}</p>}
  </Dialog>;
}
