import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn';
import { Button } from './button';
import { uiText } from '../../content/controls';
import './dialog.css';

type DialogProps = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  side?: 'center' | 'right';
};

export function Dialog({ open, ...props }: DialogProps) {
  return open && typeof document !== 'undefined' ? <OpenDialog {...props} /> : null;
}

function OpenDialog({ title, description, onClose, children, footer, side = 'center' }: Omit<DialogProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const pressedBackdrop = useRef(false);

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    panel.showModal();
    // Close before React removes the node: the browser restores the invoker.
    return () => panel.close();
  }, []);

  const outside = (x: number, y: number) => {
    const rect = ref.current!.getBoundingClientRect();
    return x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom;
  };

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget && outside(event.clientX, event.clientY);
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget && outside(event.clientX, event.clientY)) onClose();
        pressedBackdrop.current = false;
      }}
      className={cn('ledger-dialog border bg-card text-card-foreground shadow-elevated', side === 'right' && 'ledger-drawer')}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
        <div className="min-w-0 break-words">
          <h2 id={titleId} className="text-lg font-bold">{title}</h2>
          {description && <p id={descriptionId} className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        {!footer && <Button type="button" variant="ghost" size="icon" aria-label={uiText.closeDialog} onClick={onClose}><X aria-hidden="true" size={18} /></Button>}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">{children}</div>
      {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-border/70 bg-surface-subtle px-5 py-3 sm:px-6">{footer}</footer>}
    </dialog>,
    document.body
  );
}
