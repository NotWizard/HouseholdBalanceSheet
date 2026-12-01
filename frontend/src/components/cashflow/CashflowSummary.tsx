import { analysisCopy } from '../../content/analytics.ts';
import type { CashflowAnalytics } from '../../services/cashflows';
import { formatCurrency } from '../../utils/format';
import { Card, CardContent } from '../ui/card';

export function CashflowSummary({ data }: { data: CashflowAnalytics }) {
  return (
    <div className="grid gap-2 min-[440px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {[
        [analysisCopy.incomeEstimate, formatCurrency(Number(data.income), data.base_currency)],
        [analysisCopy.expenseEstimate, formatCurrency(Number(data.expense), data.base_currency)],
        [analysisCopy.surplusEstimate, formatCurrency(Number(data.balance), data.base_currency)],
        [
          analysisCopy.savingRate,
          data.surplus_rate == null
            ? '—'
            : `${Number(data.surplus_rate).toFixed(1)}%`,
        ],
      ].map(([label, value]) => (
        <Card key={label} className="flex items-center">
          <CardContent className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 p-3.5 min-[440px]:block sm:p-5">
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="break-words text-right text-xl font-semibold tabular-nums min-[440px]:mt-2 min-[440px]:text-left lg:text-2xl">
              {value}
            </div>
            <div className="col-span-2 text-right text-xs text-muted-foreground min-[440px]:mt-2 min-[440px]:text-left">
              {label === analysisCopy.savingRate
                ? analysisCopy.savingFormula
                : analysisCopy.unitEstimate(data.base_currency, data.grain === 'month' ? '月' : '周')}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
