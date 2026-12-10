import { useLayoutEffect, useState } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { buildPresetOptions, buildRangeSummary, rangeText } from './analyticsDateRangePickerState';

type Range = { startDate: string; endDate: string };
type Props = Range & { minDate: string; maxDate: string; onRangeChange: (range: Range) => void };

export function AnalyticsDateRangePicker({ startDate, endDate, minDate, maxDate, onRangeChange }: Props) {
  // A draft belongs to the bounds/range that produced it. Navigation must not
  // resurrect an obsolete draft or remount the keyboard user's focused control.
  const [editing, setEditing] = useState<Range | null>(null);
  useLayoutEffect(() => setEditing(null), [startDate, endDate, minDate, maxDate]);
  const draft = editing ?? { startDate, endDate };
  const presets = buildPresetOptions(minDate, maxDate);
  const active = presets.find(item => item.startDate === startDate && item.endDate === endDate);

  return (
    <form aria-label={rangeText.title} className="ledger-well min-w-0 max-w-full space-y-2.5 px-3 py-2.5" onSubmit={event => {
      event.preventDefault();
      setEditing(null);
      onRangeChange(draft);
    }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs font-semibold text-muted-foreground">{rangeText.title} · {buildRangeSummary(startDate, endDate, minDate, maxDate)}</span>
        {presets.map(option => (
          <Button key={option.id} size="sm" type="button" variant={option === active ? 'outline' : 'ghost'} className="px-2.5 text-xs"
            aria-pressed={option === active} onClick={() => {
              const range = { startDate: option.startDate, endDate: option.endDate };
              setEditing(null);
              onRangeChange(range);
            }}>{option.label}</Button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-[1_1_9rem] text-xs font-medium text-muted-foreground">
          {rangeText.start}
          <Input className="mt-1 font-mono text-xs" type="date" required min={minDate} max={maxDate}
            value={draft.startDate} onChange={event => setEditing({ ...draft, startDate: event.target.value })} />
        </label>
        <label className="min-w-0 flex-[1_1_9rem] text-xs font-medium text-muted-foreground">
          {rangeText.end}
          <Input className="mt-1 font-mono text-xs" type="date" required min={draft.startDate > minDate ? draft.startDate : minDate} max={maxDate}
            value={draft.endDate} onChange={event => setEditing({ ...draft, endDate: event.target.value })} />
        </label>
        <Button type="submit" variant="outline" disabled={startDate === draft.startDate && endDate === draft.endDate}>{rangeText.apply}</Button>
      </div>
    </form>
  );
}
