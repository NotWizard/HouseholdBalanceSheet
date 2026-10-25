import type { CashflowAnalytics } from '../../services/cashflows';
import { formatCurrency } from '../../utils/format';
import { Card, CardContent } from '../ui/card';

export function CashflowSummary({ data }: { data: CashflowAnalytics }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[
        ['预计收入', formatCurrency(Number(data.income), data.base_currency)],
        ['预计支出', formatCurrency(Number(data.expense), data.base_currency)],
        ['预计结余', formatCurrency(Number(data.balance), data.base_currency)],
        [
          '预计结余率',
          data.surplus_rate == null
            ? '—'
            : `${Number(data.surplus_rate).toFixed(1)}%`,
        ],
      ].map(([label, value]) => (
        <Card key={label} className="flex items-center">
          <CardContent className="w-full">
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="mt-2 break-words text-xl font-semibold tabular-nums lg:text-2xl">
              {value}
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              {label === '预计结余率'
                ? '（收入 − 支出）/ 收入'
                : `${data.base_currency} / ${data.grain === 'month' ? '月' : '周'} · 估算`}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
