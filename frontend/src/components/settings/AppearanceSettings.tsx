import { useSyncExternalStore } from 'react';
import { MonitorCog } from 'lucide-react';
import { shellCopy } from '../../content/shell';
import { settingsCopy } from '../../content/settingsCopy';
import { Select } from '../ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

const choices = ['system', 'light', 'dark'] as const;
const options = choices.map(value => ({ value, label: shellCopy[value] }));
function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

export function AppearanceSettings() {
  const value = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme ?? 'system');
  return <Card>
    <CardHeader className="pb-3"><CardTitle>{settingsCopy.appearanceSection}</CardTitle></CardHeader>
    <CardContent>
      <div className="ledger-well flex flex-wrap items-center justify-between gap-3 p-3">
        <label htmlFor="appearance" className="flex items-center gap-2 text-sm font-semibold">
          <MonitorCog size={17} aria-hidden="true" className="text-muted-foreground" />{shellCopy.theme}
        </label>
        <Select id="appearance" wrapperClassName="min-w-[8.5rem]" value={value} options={options} onChange={event =>
          window.dispatchEvent(new CustomEvent('homefolio:appearance', { detail: event.target.value }))} />
      </div>
    </CardContent>
  </Card>;
}
