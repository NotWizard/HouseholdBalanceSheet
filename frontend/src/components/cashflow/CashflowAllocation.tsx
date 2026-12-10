import { analysisCopy } from '../../content/analytics.ts';
import type { CashflowAnalytics } from '../../services/cashflows';
import { formatCurrency } from '../../utils/format';
import { CASHFLOW_COLORS } from '../../lib/financialColors';

export function CashflowAllocation({
  data,
}: {
  data: Pick<CashflowAnalytics, 'income' | 'expense' | 'base_currency' | 'grain'>;
}) {
  const income = Number(data.income),
    expense = Number(data.expense),
    deficit = expense > income,
    total = Math.max(income, expense),
    unit = data.grain === 'week' ? analysisCopy.week : analysisCopy.month;
  if (total === 0)
    return (
      <p className="py-10 text-sm text-muted-foreground">{analysisCopy.emptyEstimate}</p>
    );
  const first = deficit ? income : expense,
    second = total - first,
    firstPercent = (first * 100) / total,
    segments = [
      {
        label: deficit ? analysisCopy.coveredIncome : analysisCopy.expenseEstimate,
        amount: first,
        percent: firstPercent,
        share: firstPercent.toFixed(1),
        color: deficit ? CASHFLOW_COLORS.income : CASHFLOW_COLORS.expense,
      },
      {
        label: deficit ? analysisCopy.deficitEstimate : analysisCopy.surplusEstimate,
        amount: second,
        percent: 100 - firstPercent,
        share: (100 - Number(firstPercent.toFixed(1))).toFixed(1),
        color: deficit ? CASHFLOW_COLORS.deficit : CASHFLOW_COLORS.surplus,
      },
    ];
  return (
    <div role="group" aria-label={analysisCopy.cashflowAllocation} className="space-y-6 py-3">
      <div>
        <p className="text-sm text-muted-foreground">
          {deficit ? analysisCopy.expenseEstimate : analysisCopy.incomeEstimate} · {unit}{analysisCopy.average}</p>
        <p className="ledger-amount mt-2 break-words text-2xl font-semibold tabular-nums">
          {formatCurrency(total, data.base_currency)}
        </p>
      </div>
      <div aria-hidden="true" className="bg-hatch-subtle flex h-5 gap-px overflow-hidden rounded-lg bg-surface-strong">
        {segments.map((segment) => (
          <div
            key={segment.label}
            className="rounded-md"
            style={{ width: `${segment.percent}%`, backgroundColor: segment.color }}
          />
        ))}
      </div>
      <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {segments.map((segment) => (
          <div key={segment.label} className="ledger-well p-3">
            <dt className="flex flex-wrap items-center gap-2 text-sm">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: segment.color }} />
              {segment.label}
              {!deficit ? (
                <span className="tabular-nums text-muted-foreground">
                  {segment.share}%
                </span>
              ) : null}
            </dt>
            <dd className={`ledger-amount mt-2 break-words text-xl font-semibold tabular-nums ${deficit && segment.label === analysisCopy.deficitEstimate ? 'text-destructive' : ''}`}>
              {formatCurrency(segment.amount, data.base_currency)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {deficit
          ? analysisCopy.deficitHint(formatCurrency(second, data.base_currency), unit)
          : analysisCopy.distributionHint}
      </p>
    </div>
  );
}
