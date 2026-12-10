import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { shellCopy } from '../../content/shell';
import { cn } from '../../lib/cn';
import { Button } from '../ui/button';

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  return () => observer.disconnect();
}

function resolvedDark() { return document.documentElement.classList.contains('dark'); }

export function ThemeQuickToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, resolvedDark);
  const label = dark ? shellCopy.switchToLight : shellCopy.switchToDark;
  const Icon = dark ? Sun : Moon;
  return <Button type="button" variant="outline" size="icon" className={cn('rounded-full', className)}
    aria-label={label} title={label} onClick={() => {
      const next = resolvedDark() ? 'light' : 'dark';
      window.dispatchEvent(new CustomEvent('homefolio:appearance', { detail: next }));
    }}><Icon aria-hidden="true" size={17} strokeWidth={1.8} /></Button>;
}
