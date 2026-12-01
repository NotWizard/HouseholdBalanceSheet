import { Info } from 'lucide-react';
import {
  type ReactNode,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { cn } from '../../lib/cn';
import { uiText } from '../../content/controls';
import {
  calculateTooltipPosition,
  type TooltipPosition,
} from './tooltipPosition';

type TooltipProps = {
  content: ReactNode;
  label?: string;
  className?: string;
};

export function Tooltip({ content, label = uiText.showHelp, className }: TooltipProps) {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  const hide = useCallback(() => {
    setOpen(false);
    setPosition(null);
  }, []);
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const tooltip = tooltipRef.current;
    if (!trigger || !tooltip) return;

    setPosition(
      calculateTooltipPosition(
        trigger.getBoundingClientRect(),
        tooltip.getBoundingClientRect(),
        { width: window.innerWidth, height: window.innerHeight }
      )
    );
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = tooltipRef.current;
    if (panel && typeof panel.showPopover === 'function') {
      panel.setAttribute('popover', 'manual');
      panel.showPopover();
    }
    const dismissOutside = (event: Event) => {
      const path = event.composedPath();
      if (!path.includes(triggerRef.current!) && !path.includes(panel!)) hide();
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault(); // Dismiss the hint, not the enclosing native dialog.
        hide();
      }
    };
    updatePosition();
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissEscape);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      panel?.hidePopover?.();
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissEscape);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition, hide]);

  return (
    <span
      className={cn('inline-flex items-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={(event) => {
        if (document.activeElement !== triggerRef.current &&
            !(event.relatedTarget instanceof Node && tooltipRef.current?.contains(event.relatedTarget))) hide();
      }}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hide();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <span
              ref={tooltipRef}
              id={tooltipId}
              role="tooltip"
              data-placement={position?.placement}
              className="fixed inset-auto z-[60] m-0 w-52 max-w-[calc(100vw-1rem)] overflow-visible break-words rounded-lg border bg-popover text-xs leading-5 text-popover-foreground shadow-elevated before:absolute before:inset-x-0 before:h-2 data-[placement=bottom]:before:bottom-full data-[placement=top]:before:top-full"
              style={
                position
                  ? { left: position.left, top: position.top }
                  : { left: 0, top: 0, visibility: 'hidden' }
              }
            >
              <span className="block max-h-[calc(100dvh-1rem)] overflow-y-auto px-3 py-2">{content}</span>
            </span>,
            triggerRef.current?.closest('dialog') ?? document.body
          )
        : null}
    </span>
  );
}
