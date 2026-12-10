import { cn } from '../../lib/cn';
import { splitFormattedAmount } from './formattedAmountParts';

export function FormattedAmount({ value, className }: { value: string; className?: string }) {
  const { prefix, integer, fraction, suffix } = splitFormattedAmount(value);
  return <span className={cn('ledger-amount font-semibold', className)}>
    {prefix && <span className="ledger-amount-affix">{prefix}</span>}
    <span>{integer}</span>
    {(fraction || suffix) && <span className="ledger-amount-affix">{fraction}{suffix}</span>}
  </span>;
}
