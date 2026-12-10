import { entryCopy } from '../../content/entryCopy';
import { ArrowRight, RefreshCw } from 'lucide-react';

import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { cn } from '../../lib/cn';
import {
  formatTargetRatio,
  formatTargetRatioDelta,
  formatTargetRatioSummary,
  TARGET_RATIO_EPSILON,
  type NormalizationPlan,
} from './entryPageLogic';

type EntryNormalizeDialogProps = {
  open: boolean;
  memberName: string;
  plan: NormalizationPlan;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: () => void;
};

export function EntryNormalizeDialog({
  open,
  memberName,
  plan,
  pending,
  error,
  onClose,
  onSubmit,
}: EntryNormalizeDialogProps) {
  const empty = plan.items.length === 0;
  const noChanges =
    plan.items.length > 0 &&
    plan.items.every((item) => Math.abs(item.delta) <= TARGET_RATIO_EPSILON);
  const reasonHint = entryCopy.normalizeExplanation;

  return (
    <Dialog
      open={open}
      title={entryCopy.normalizeTitle(memberName)}
      description={
        empty
          ? entryCopy.noAdjustable
          : entryCopy.allocationPlan(reasonHint, formatTargetRatioSummary(plan.beforeTotal), formatTargetRatioSummary(plan.afterTotal))
      }
      onClose={pending ? () => undefined : onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>{entryCopy.cancel}</Button>
          <Button onClick={onSubmit} disabled={pending || empty || noChanges}>
            <RefreshCw className={cn('mr-1 h-4 w-4', pending && 'motion-safe:animate-spin')} />
            {pending ? entryCopy.normalizing : entryCopy.confirmAdjustment}
          </Button>
        </>
      }
    >
      {error ? (
        <div className="mb-3 rounded-xl border border-negative/25 bg-negative-tint/70 p-4 text-sm text-negative">
          {error}
        </div>
      ) : null}
      {empty ? (
        <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">{entryCopy.needPositive}</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border/70">
          <Table className="min-w-[520px] [&_th]:whitespace-nowrap [&_td:not(:first-child)]:whitespace-nowrap">
            <TableHeader>
              <TableRow>
                <TableHead>{entryCopy.assetName}</TableHead>
                <TableHead className="text-right">{entryCopy.currentRatio}</TableHead>
                <TableHead className="w-12 text-center">→</TableHead>
                <TableHead className="text-right">{entryCopy.suggestedRatio}</TableHead>
                <TableHead className="text-right">{entryCopy.change}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {plan.items.map((item) => {
                const changed = Math.abs(item.delta) > TARGET_RATIO_EPSILON;
                const direction = item.delta > 0 ? 'up' : 'down';
                return (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-52 break-words font-medium">{item.name}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {item.current == null ? '-' : formatTargetRatio(item.current, 2)}
                    </TableCell>
                    <TableCell className="text-center">
                      <ArrowRight className="mx-auto h-3.5 w-3.5 text-muted-foreground" />
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium">
                      {formatTargetRatio(item.proposed, 2)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right tabular-nums text-xs',
                        !changed && 'text-muted-foreground',
                        changed && direction === 'up' && 'text-positive',
                        changed && direction === 'down' && 'text-negative'
                      )}
                    >
                      {changed
                        ? `${direction === 'up' ? '+' : '−'}${formatTargetRatioDelta(item.delta)}`
                        : entryCopy.unchanged}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {noChanges ? (
            <div className="bg-positive-tint/40 px-4 py-2 text-xs text-positive">{entryCopy.alreadyBalanced}</div>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
