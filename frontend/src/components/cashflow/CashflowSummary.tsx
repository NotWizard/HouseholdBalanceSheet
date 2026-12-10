import { ArrowDownLeft, ArrowUpRight, Gauge, Wallet } from 'lucide-react';
import { analysisCopy } from '../../content/analytics.ts';
import { cn } from '../../lib/cn';
import type { CashflowAnalytics } from '../../services/cashflows';
import { formatCurrency, formatPercent } from '../../utils/format';
import { Card } from '../ui/card';
import { FormattedAmount } from '../ui/FormattedAmount';

export function CashflowSummary({ data }: { data: CashflowAnalytics }) {
  const balance = Number(data.balance);
  const balanceTone = balance < 0 ? 'bg-negative-tint text-negative' : 'bg-positive-tint text-positive';
  const unit = analysisCopy.unitEstimate(data.base_currency, data.grain === 'month' ? '月' : '周');
  const metrics = [
    { label: analysisCopy.incomeEstimate, value: formatCurrency(Number(data.income), data.base_currency), icon: ArrowDownLeft, tone: 'bg-accent text-accent-foreground', caption: unit },
    { label: analysisCopy.expenseEstimate, value: formatCurrency(Number(data.expense), data.base_currency), icon: ArrowUpRight, tone: 'bg-negative-tint text-negative', caption: unit },
    { label: analysisCopy.surplusEstimate, value: formatCurrency(balance, data.base_currency), icon: Wallet, tone: balanceTone, caption: unit },
    { label: analysisCopy.savingRate, value: data.surplus_rate == null ? '—' : formatPercent(Number(data.surplus_rate), 1),
      icon: Gauge, tone: balanceTone, caption: analysisCopy.savingFormula },
  ];
  return <div className="grid gap-3 min-[440px]:grid-cols-2 xl:grid-cols-4">
    {metrics.map(({ label, value, icon: Icon, tone, caption }) => (
      <Card key={label} className="space-y-3 p-4">
        <div className="flex items-center gap-2.5">
          <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg', tone)}>
            <Icon aria-hidden="true" size={15} strokeWidth={1.8} />
          </span>
          <p className="text-sm font-semibold">{label}</p>
        </div>
        <div className="ledger-well space-y-1 px-3 py-2.5">
          <FormattedAmount value={value} className="block text-xl tracking-tight xl:text-2xl" />
          <p className="text-xs text-muted-foreground">{caption}</p>
        </div>
      </Card>
    ))}
  </div>;
}
