export function formatCurrency(value: number, currency = 'CNY') {
  if (!Number.isFinite(value)) return '—';
  // Intl currency style only accepts three-letter identifiers. The ledger
  // also supports longer units (e.g. USDT); keep their code explicit.
  if (!/^[A-Z]{3}$/i.test(currency))
    return `${currency} ${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—';
}

export function formatPercent(value: number, digits = 2) {
  return `${formatNumber(value, digits)}%`;
}

export function businessDate(timeZone: string, instant = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const part = (type: 'year' | 'month' | 'day') => parts.find((p) => p.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function formatUtcDateTime(value: string, timeZone?: string) {
  if (!timeZone) return '—';
  const iso = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? value : `${value}Z`;
  const instant = new Date(iso);
  return Number.isFinite(instant.getTime()) ? instant.toLocaleString('zh-CN', { timeZone }) : '—';
}
