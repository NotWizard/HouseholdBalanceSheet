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
    unit = data.grain === 'week' ? '周' : '月';
  if (total === 0)
    return (
      <p className="py-10 text-sm text-muted-foreground">
        暂无可分配的预计收入或支出，请先在现金流页面添加大项。
      </p>
    );
  const first = deficit ? income : expense,
    second = total - first,
    firstPercent = (first * 100) / total,
    segments = [
      {
        label: deficit ? '收入覆盖' : '预计支出',
        amount: first,
        percent: firstPercent,
        share: firstPercent.toFixed(1),
        color: deficit ? CASHFLOW_COLORS.income : CASHFLOW_COLORS.expense,
      },
      {
        label: deficit ? '预计缺口' : '预计结余',
        amount: second,
        percent: 100 - firstPercent,
        share: (100 - Number(firstPercent.toFixed(1))).toFixed(1),
        color: deficit ? CASHFLOW_COLORS.deficit : CASHFLOW_COLORS.surplus,
      },
    ];
  return (
    <div role="group" aria-label="预计收支分配" className="space-y-6 py-3">
      <div>
        <p className="text-sm text-muted-foreground">
          {deficit ? '预计支出' : '预计收入'} · {unit}均
        </p>
        <p className="mt-2 break-words text-2xl font-semibold tabular-nums">
          {formatCurrency(total, data.base_currency)}
        </p>
      </div>
      <div aria-hidden="true" className="flex h-10 overflow-hidden rounded-lg bg-secondary">
        {segments.map((segment) => (
          <div
            key={segment.label}
            style={{ width: `${segment.percent}%`, backgroundColor: segment.color }}
          />
        ))}
      </div>
      <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {segments.map((segment) => (
          <div key={segment.label} className="min-w-0">
            <dt className="flex flex-wrap items-center gap-2 text-sm">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: segment.color }} />
              {segment.label}
              {!deficit ? (
                <span className="tabular-nums text-muted-foreground">
                  {segment.share}%
                </span>
              ) : null}
            </dt>
            <dd className={`mt-2 break-words text-xl font-semibold tabular-nums ${deficit && segment.label === '预计缺口' ? 'text-destructive' : ''}`}>
              {formatCurrency(segment.amount, data.base_currency)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {deficit
          ? `预计收入不足以覆盖支出，还差 ${formatCurrency(second, data.base_currency)} / ${unit}。上方分配条以预计支出为总长度。`
          : '整条代表预计收入，分为支出与结余；仅为大项估算，不代表实际流水。'}
      </p>
    </div>
  );
}
