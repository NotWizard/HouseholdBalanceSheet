export const rangeText = {
  title: '时间区间', start: '开始日期', end: '结束日期', apply: '应用区间',
  missing: '暂未设置', all: '全部时间', oneDay: '单日视图',
  days: (count: number) => `已选 ${count} 天`,
  presets: [
    { id: 'last3Months', months: 3, label: '近3个月' },
    { id: 'last6Months', months: 6, label: '近6个月' },
    { id: 'last1Year', months: 12, label: '近1年' },
  ],
} as const;

// These are already ledger civil dates, not instants in the browser's time zone.
function civilDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value ? day : null;
}

export function buildRangeSummary(startDate: string, endDate: string, minDate: string, maxDate: string): string {
  const start = civilDate(startDate);
  const end = civilDate(endDate);
  if (!start || !end || end < start) return rangeText.missing;
  if (startDate === minDate && endDate === maxDate) return rangeText.all;
  const count = (end.getTime() - start.getTime()) / 86_400_000 + 1;
  return count === 1 ? rangeText.oneDay : rangeText.days(count);
}

export function buildPresetOptions(minDate: string, maxDate: string) {
  const end = civilDate(maxDate);
  if (!civilDate(minDate) || !end || maxDate < minDate) return [];
  return rangeText.presets.map(({ id, months, label }) => {
    const target = new Date(end);
    target.setUTCMonth(end.getUTCMonth() - months + 1, 0);
    target.setUTCDate(Math.min(end.getUTCDate(), target.getUTCDate()));
    const start = target.toISOString().slice(0, 10);
    return { id, label, startDate: start < minDate ? minDate : start, endDate: maxDate };
  });
}
