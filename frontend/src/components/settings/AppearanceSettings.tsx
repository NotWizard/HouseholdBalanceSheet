import { useSyncExternalStore } from 'react';
import { shellCopy } from '../../content/shell';
import { Select } from '../ui/select';
import { Card, CardContent } from '../ui/card';

const choices = ['system', 'light', 'dark'] as const;
const options = choices.map(value => ({ value, label: shellCopy[value] }));
function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

export function AppearanceSettings() {
  const value = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme ?? 'system');
  return <Card><CardContent className="flex flex-wrap items-center justify-between gap-4">
    <label htmlFor="appearance" className="text-sm font-semibold">{shellCopy.theme}</label>
    <Select id="appearance" value={value} options={options} onChange={event =>
      window.dispatchEvent(new CustomEvent('homefolio:appearance', { detail: event.target.value }))} />
  </CardContent></Card>;
}
