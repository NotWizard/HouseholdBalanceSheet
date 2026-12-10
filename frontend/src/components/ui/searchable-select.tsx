import { Check, ChevronDown, Search } from 'lucide-react';
import * as React from 'react';
import { cn } from '../../lib/cn';
import { lineFieldStyle } from './controlStyles';
import { uiText } from '../../content/controls';

export interface SearchableSelectOption {
  label: string;
  value: string | number;
  searchText?: string;
}

type SearchableSelectProps = {
  id?: string;
  'aria-label'?: string;
  value: string;
  options: SearchableSelectOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
};

export const SearchableSelect = React.forwardRef<HTMLInputElement, SearchableSelectProps>(
  ({ id, 'aria-label': label, value, options, onValueChange, placeholder = uiText.searchOptions,
    emptyMessage = uiText.noOptions, disabled = false, className, inputClassName }, ref) => {
    const input = React.useRef<HTMLInputElement>(null);
    const list = React.useRef<HTMLUListElement>(null);
    const listId = React.useId();
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState<string | null>(null);
    const [highlight, setHighlight] = React.useState<string | null>(null);
    React.useImperativeHandle(ref, () => input.current!);
    const selected = options.find(option => String(option.value) === value);
    const term = query?.trim().toLowerCase();
    const results = term ? options.filter(option =>
      `${option.label} ${option.value} ${option.searchText ?? ''}`.toLowerCase().includes(term)) : options;
    const index = results.findIndex(option => String(option.value) === highlight);
    const active = index < 0 ? 0 : index;

    const begin = () => { setQuery(null); setHighlight(value); setOpen(true); };
    const choose = (option: SearchableSelectOption) => {
      onValueChange(String(option.value));
      setOpen(false);
    };

    React.useLayoutEffect(() => {
      const panel = list.current;
      const anchor = input.current;
      if (!open || !panel || !anchor || typeof panel.showPopover !== 'function') return;
      // With no Popover API the list stays in normal flow, inside the scrollable form.
      panel.setAttribute('popover', 'manual');
      panel.showPopover();
      const position = () => {
        const rect = anchor.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom - 8;
        const above = rect.top - 8;
        const up = below < 180 && above > below;
        Object.assign(panel.style, {
          position: 'fixed', margin: '0', inset: 'auto', left: `${rect.left}px`, width: `${rect.width}px`,
          maxHeight: `${Math.max(0, Math.min(240, up ? above : below))}px`,
          ...(up ? { bottom: `${window.innerHeight - rect.top + 4}px` } : { top: `${rect.bottom + 4}px` }),
        });
      };
      position();
      window.addEventListener('resize', position);
      window.addEventListener('scroll', position, true);
      return () => {
        panel.hidePopover();
        window.removeEventListener('resize', position);
        window.removeEventListener('scroll', position, true);
      };
    }, [open]);

    React.useLayoutEffect(() => {
      if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
    }, [active, open, query]);

    return (
      <div className={cn('min-w-0', className)}>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={input} id={id} role="combobox" type="text" autoComplete="off"
            aria-label={label ?? (id ? undefined : placeholder)} aria-autocomplete="list"
            aria-expanded={open} aria-controls={open ? listId : undefined}
            aria-activedescendant={open && results.length ? `${listId}-${active}` : undefined}
            value={(open ? query : null) ?? selected?.label ?? ''} placeholder={placeholder} disabled={disabled}
            className={cn(lineFieldStyle, 'pl-9 pr-10', inputClassName)}
            onFocus={event => event.currentTarget.select()}
            onClick={() => { if (!open) begin(); }}
            onBlur={() => setOpen(false)}
            onChange={event => { setQuery(event.target.value); setHighlight(null); setOpen(true); }}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
              if (event.key === 'Escape' && open) {
                event.preventDefault(); event.stopPropagation(); setOpen(false);
              } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                if (!open) { begin(); return; }
                const next = Math.max(0, Math.min(active + (event.key === 'ArrowDown' ? 1 : -1), results.length - 1));
                setHighlight(results[next] ? String(results[next].value) : null);
              } else if (event.key === 'Enter' && open) {
                event.preventDefault();
                if (results[active]) choose(results[active]);
              }
            }}
          />
          <button
            type="button" tabIndex={-1} disabled={disabled} aria-label={uiText.toggleOptions}
            aria-expanded={open} aria-controls={open ? listId : undefined}
            className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
            onMouseDown={event => event.preventDefault()}
            onClick={() => { input.current?.focus(); if (open) setOpen(false); else begin(); }}
          >
            <ChevronDown aria-hidden="true" className={cn('h-4 w-4 motion-safe:transition-transform', open && 'rotate-180')} />
          </button>
        </div>
        {open && (
          <ul ref={list} id={listId} role="listbox" aria-label={label ?? placeholder}
            className="mt-1.5 max-h-60 overflow-y-auto overscroll-contain rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-elevated"
            onMouseDown={event => event.preventDefault()}>
            {results.map((option, i) => (
              <li key={option.value} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                className={cn('flex cursor-pointer items-center justify-between gap-2 break-words rounded-md px-3 py-2 text-sm hover:bg-secondary', i === active && 'bg-secondary text-secondary-foreground')}
                onClick={() => choose(option)}>
                <span>{option.label}</span>
                {String(option.value) === value && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
              </li>
            ))}
            {!results.length && <li role="option" aria-disabled="true" aria-selected="false" className="px-3 py-2 text-sm text-muted-foreground">{emptyMessage}</li>}
          </ul>
        )}
      </div>
    );
  }
);
SearchableSelect.displayName = 'SearchableSelect';
